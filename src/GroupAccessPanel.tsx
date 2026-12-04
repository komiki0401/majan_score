import {useState} from 'react';
import type {CloudConnection} from './cloud';
export function GroupAccessPanel({cloud,settings=false}:{cloud:CloudConnection;settings?:boolean}){
 const [message,setMessage]=useState('');
 async function copy(){try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(cloud.shareURL());setMessage('コピーしました');}catch{setMessage('URL欄を選択してコピーしてください。');}}
 return <section className="panel group-sharing group-access"><div className="panel-heading"><h2>{settings?'グループの共有設定':cloud.groupName||'グループの雀録'}</h2><span className="pill">みんなで記録</span></div><div className="cloud-body">
 {cloud.groupError&&<p role="alert">{cloud.groupError}</p>}
 {cloud.readOnly?<p role="status">以前の閲覧用URLです。作成した方から、このグループの共有URLを受け取って開いてください。</p>:<><p>このURLを開いた人は誰でも、参加者登録・スコア入力・編集ができます。ログイン不要です。</p><label>共有URL<input aria-label={settings?'設定のグループ共有URL':'グループの共有URL'} readOnly value={cloud.shareURL()} onFocus={e=>e.target.select()}/></label><button className="button secondary" onClick={()=>void copy()}>共有URLをコピー</button></>}
 {message&&<p role="status">{message}</p>}
 </div></section>;
}
