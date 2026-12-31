import {DatabaseSync} from 'node:sqlite';
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from 'node:crypto';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const MAGIC=Buffer.from('OMARBACK1');
export function backup(source,dest,password){
 if(typeof password!=='string'||password.length<16)throw Error('Use a backup passphrase of at least 16 characters');
 const temp=mkdtempSync(path.join(tmpdir(),'omar-backup-'));
 try{
  const snap=path.join(temp,'snapshot.sqlite'),db=new DatabaseSync(source,{readOnly:true});
  try{db.exec("VACUUM INTO '"+snap.replaceAll("'","''")+"'")}finally{db.close()}
  const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(password,salt,32),c=createCipheriv('aes-256-gcm',key,iv);
  c.setAAD(MAGIC);const encrypted=Buffer.concat([c.update(readFileSync(snap)),c.final()]);
  writeFileSync(dest,Buffer.concat([MAGIC,salt,iv,c.getAuthTag(),encrypted]),{flag:'wx',mode:0o600});
 }finally{rmSync(temp,{recursive:true,force:true})}
}
export function restore(source,dest,password){
 if(existsSync(dest))throw Error('Restore never overwrites an existing database');
 const b=readFileSync(source);if(!b.subarray(0,MAGIC.length).equals(MAGIC)||b.length<53)throw Error('Invalid backup');
 const i=MAGIC.length,d=createDecipheriv('aes-256-gcm',scryptSync(password,b.subarray(i,i+16),32),b.subarray(i+16,i+28));d.setAAD(MAGIC);d.setAuthTag(b.subarray(i+28,i+44));
 const plain=Buffer.concat([d.update(b.subarray(i+44)),d.final()]);
 if(!plain.subarray(0,16).equals(Buffer.from('SQLite format 3\0')))throw Error('Invalid SQLite snapshot');
 writeFileSync(dest,plain,{flag:'wx',mode:0o600});
 // Restored login sessions must never remain valid.
 const db=new DatabaseSync(dest);try{db.exec('DELETE FROM sessions')}finally{db.close()}
}
if(process.argv[1]?.endsWith('backup.mjs')){const [mode,src,dst]=process.argv.slice(2);if(!['backup','restore'].includes(mode)||!src||!dst||!process.env.BACKUP_PASSPHRASE)throw Error('backup.mjs backup|restore SOURCE DEST with BACKUP_PASSPHRASE');(mode==='backup'?backup:restore)(src,dst,process.env.BACKUP_PASSPHRASE)}
