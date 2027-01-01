/**
 * Trusted backend adapter. Never trust a UID or a code supplied by the browser
 * on its own. An approved management-level linkage is additionally required.
 * Firebase Admin SDK is intentionally initialized only when explicitly configured.
 */
export async function createFirebaseBridge(projectId) {
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(projectId||'')) throw Error('Invalid Firebase project id');
  const {initializeApp,applicationDefault}=await import('firebase-admin/app');
  const {getAuth}=await import('firebase-admin/auth');
  const {getFirestore}=await import('firebase-admin/firestore');
  const app=initializeApp({credential:applicationDefault(),projectId},'omar-management');
  const auth=getAuth(app), firestore=getFirestore(app);
  return async function verifyLabToken(token,code) {
    if(typeof token!=='string'||token.length>16384||!/^[A-Z0-9]{8,24}$/.test(code))return null;
    try {
      // Check token signature, expiration, project audience and revocation.
      const decoded=await auth.verifyIdToken(token,true);
      if(!decoded.uid||decoded.aud!==projectId)return null;
      const snap=await firestore.doc('codes/'+code).get();
      if(!snap.exists)return null;
      const d=snap.data(),expiry=d.exp?.toMillis?.()??(typeof d.exp==='string'?Date.parse(d.exp):null);
      if(d.locked===true||d.disabled===true||(d.exp!=null&&(!Number.isFinite(expiry)||expiry<=Date.now()))||!Array.isArray(d.devices)||!d.devices.includes(decoded.uid))return null;
      return {uid:decoded.uid};
    } catch { return null; } // no token, account, or secret logged
  };
}
