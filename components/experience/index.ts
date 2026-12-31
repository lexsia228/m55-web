/**
 * Experience Control Plane component map.
 * Does not duplicate PublicShell / PublicHeader / trait catalog / plan model.
 */

export {
  ExperienceReading,
  PageLead,
  EditorialSection,
  ResultIdentity,
  EvidenceSection,
  SceneSection,
  TrustSummary,
  PrintFrame,
} from './ExperiencePrimitives';

export { EXPERIENCE_COMPONENT_OWNERS } from './experienceComponentOwners';
export { default as PremiumExperienceSurface } from './PremiumExperienceSurface';
export { default as PremiumDecisionSurface } from './PremiumDecisionSurface';
export { default as WaitScene } from './WaitScene';
export {
  WAIT_SCENE_KINDS,
  resolveWaitScenePhase,
  canShowFinishedLook,
} from './waitSceneModel';
