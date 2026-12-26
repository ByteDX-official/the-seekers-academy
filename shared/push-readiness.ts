export const notificationPermissions=['default','granted','denied','unsupported','unknown'] as const
export type ReportedPermission=typeof notificationPermissions[number]
export const readinessLabels={
  subscribed:'Enabled and subscribed',
  missing:'Permission granted but subscription missing',
  disabled:'Not enabled',
  blocked:'Permission blocked',
  unsupported:'Unsupported device',
  unknown:'Status unknown or not recently checked',
} as const
export type PushReadiness=keyof typeof readinessLabels
export type PushConfig={enabled:boolean;publicKey:string|null;subscribed:boolean;optedOut:boolean;sharedDevice:boolean;requiresProfileConsent:boolean;endpointDigest:string|null}
