"""Human-local input bridge for the unchanged reviewed Executor."""
import errno
import getpass
import hashlib
import json
import os
import pty
import re
import shutil
import stat
import subprocess
import termios
import warnings
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path('/private/tmp/m55-p5-human-executor.1s6sGH')
EXECUTOR = ROOT / 'scripts/preview/m55_pair_p5_deletion_human_executor.ts'
SHA = 'c5a1699fe0d2ad2c0afc662263f0f507d2ae58f2da098d675cbe619df4257c9e'
PREFIX = 'M55_PAIR_P5_PREVIEW_DELETE_01'
PROMPTS = (b'Private metadata JSON (finish with Ctrl-D): ',
           b'Original connection-config JSON (finish with Ctrl-D): ')


def require(ok):
    if not ok:
        raise ValueError('HOLD')


def private_json(file):
    with os.fdopen(os.open(file, os.O_RDONLY | os.O_NOFOLLOW), 'rb') as stream:
        info = os.fstat(stream.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid()
                and stat.S_IMODE(info.st_mode) == 0o600 and info.st_size < 8192)
        return json.load(stream)


def encode(data):
    payload = json.dumps(data, ensure_ascii=True, separators=(',', ':')).encode()
    require(0 < len(payload) <= 8192)
    return payload


def bridge(command, metadata, config_input):
    pid, fd = pty.fork()
    if pid == 0:
        try:
            os.execv(command[0], command)
        finally:
            os._exit(127)
    pending, index, complete, flags = b'', 0, False, []
    try:
        while True:
            try:
                data = os.read(fd, 4096)
            except OSError as exc:
                if exc.errno != errno.EIO:
                    raise
                break
            if not data:
                break
            pending += data
            require(len(pending) <= 65536)
            while b'\n' in pending:
                line, pending = pending.split(b'\n', 1)
                line = line.strip()
                if line == b'SEED_CONFIRMED':
                    complete = True
                elif re.fullmatch(rb'HOLD_[A-Z0-9_]{1,100}( HOLD_[A-Z0-9_]{1,100})*', line):
                    flags.extend(line.decode().split())
            if index < 2 and pending == PROMPTS[index]:
                require(not termios.tcgetattr(fd)[3] & (termios.ECHO | termios.ICANON))
                value = metadata if index == 0 else config_input()
                require(0 < len(value) <= 8192 and b'\x04' not in value)
                # Complete a single hidden input frame only after the prompt and terminal check.
                frame = memoryview(value + b'\x04')
                while frame:
                    frame = frame[os.write(fd, frame):]
                index += 1
    finally:
        os.close(fd)
        _, status = os.waitpid(pid, 0)
    return index == 2 and complete and os.waitstatus_to_exitcode(status) == 0, flags


def main():
    require(os.isatty(0) and os.isatty(2))
    require(hashlib.sha256(EXECUTOR.read_bytes()).hexdigest() == SHA)
    os.chdir(ROOT)
    node = shutil.which('node')
    require(node)
    verify = subprocess.run([node, '--import', 'tsx', str(EXECUTOR), 'verify-local', '--human-authorized', SHA],
                            capture_output=True, check=True)
    require(verify.stdout.strip() == b'LOCAL_BINDING_VERIFIED')
    custody = Path.home() / '.m55-pair-p5-human/evidence'
    info = custody.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid() and stat.S_IMODE(info.st_mode) == 0o700)
    recorded = private_json(custody / (PREFIX + '.private-subject.json'))
    subject = recorded['subjectId']
    require(isinstance(subject, str) and subject == recorded['verifiedDevelopmentSubjectId']
            and re.fullmatch(r'user_[A-Za-z0-9]{8,128}', subject))
    approval = private_json(custody / (PREFIX + '.seed-approval.json'))['approval']
    require(datetime.now(timezone.utc) < datetime.fromisoformat(approval['expires_at'].replace('Z', '+00:00')))
    require(not os.path.lexists(custody / (PREFIX + '.seed-confirmed.json')))
    receipt_dir = Path.home() / '.m55-pair-p5-preview-deletion'
    if os.path.lexists(receipt_dir):
        require(not receipt_dir.is_symlink() and receipt_dir.is_dir())
        require(not os.path.lexists(receipt_dir / hashlib.sha256(subject.encode()).hexdigest()))
    ca = (Path.home() / 'Downloads/m55-preview-root-ca.crt').read_text()
    metadata = encode({'subjectId': subject, 'verifiedDevelopmentSubjectId': recorded['verifiedDevelopmentSubjectId']})

    def config_input():
        with warnings.catch_warnings():
            warnings.simplefilter('error', getpass.GetPassWarning)
            password = getpass.getpass('Preview DB password: ')
        require(password)
        return encode({'host': 'aws-1-ap-northeast-1.pooler.supabase.com', 'port': 5432,
                       'database': 'postgres', 'user': 'postgres.sbogwyzldjxxouhqtpnq',
                       'password': password, 'sslmode': 'require', 'tlsCaPem': ca})

    confirmed, flags = bridge([node, '--import', 'tsx', str(EXECUTOR), 'seed', '--human-authorized', SHA],
                              metadata, config_input)
    print('SEED_CONFIRMED' if confirmed else ' '.join(flags) or 'HOLD_PAIR_P5_INPUT_OR_STATUS_UNCONFIRMED')
    return 0 if confirmed else 1


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (Exception, KeyboardInterrupt):
        print('HOLD_PAIR_P5_INPUT_OR_STATUS_UNCONFIRMED')
        raise SystemExit(1)
