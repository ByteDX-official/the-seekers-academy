import type { Ctx } from './core'
import { db, digest } from './core'

// d is the exact authenticated device session, including independently selected shared profiles.
export const subscriptionExists=`(EXISTS(SELECT 1 FROM push_subscriptions ps WHERE ps.session_id=d.id)
  OR EXISTS(SELECT 1 FROM installation_profiles ip JOIN installation_subscriptions ins ON ins.installation_id=ip.installation_id
    WHERE ip.session_id=d.id AND ip.push_enabled=1))`
const checkedNow="CAST(unixepoch('now') AS INTEGER)*1000"
const eligible=`d.revoked_at IS NULL AND d.expires_at>${checkedNow} AND d.idle_until>${checkedNow}`
export const readinessStatus=`CASE
  WHEN NOT (${eligible}) OR r.checked_at IS NULL OR r.checked_at<${checkedNow}-2592000000 THEN 'unknown'
  WHEN r.permission='denied' THEN 'blocked'
  WHEN r.permission='unsupported' THEN 'unsupported'
  WHEN r.opted_out=1 OR r.permission='default' THEN 'disabled'
  WHEN r.permission='granted' THEN CASE WHEN ${subscriptionExists} THEN 'subscribed' ELSE 'missing' END
  ELSE 'unknown' END`
export const studentReadinessSql=`COALESCE((SELECT ${readinessStatus} readiness FROM device_sessions d
  LEFT JOIN device_notification_readiness r ON r.session_id=d.id WHERE d.user_id=u.id AND ${eligible}
  ORDER BY CASE readiness WHEN 'subscribed' THEN 0 WHEN 'unknown' THEN 2 ELSE 1 END,r.checked_at DESC LIMIT 1),'unknown')`

export async function pushConfig(c:Ctx) {
  const row=await db(c).one<{endpoint:string|null;opted_out:number;push_enabled:number|null}>(`
    SELECT
      COALESCE((SELECT endpoint FROM push_subscriptions WHERE session_id=d.id LIMIT 1),
      CASE WHEN ip.push_enabled=1 THEN (SELECT endpoint FROM installation_subscriptions WHERE installation_id=ip.installation_id) END) endpoint,
      COALESCE(r.opted_out,0) opted_out,ip.push_enabled
    FROM device_sessions d LEFT JOIN device_notification_readiness r ON r.session_id=d.id
    LEFT JOIN installation_profiles ip ON ip.session_id=d.id WHERE d.id=?`,c.get('session').sessionId)
  const {PUSH_ENABLED,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY,VAPID_SUBJECT}=c.env
  const enabled=PUSH_ENABLED==='true'&&Boolean(VAPID_PUBLIC_KEY&&VAPID_PRIVATE_KEY&&VAPID_SUBJECT)
  return c.json({enabled,publicKey:enabled?VAPID_PUBLIC_KEY:null,subscribed:Boolean(row?.endpoint),
    optedOut:Boolean(row?.opted_out),sharedDevice:Boolean(c.get('installation')),
    requiresProfileConsent:row?.push_enabled===0,
    endpointDigest:row?.endpoint?await digest(row.endpoint):null})
}
