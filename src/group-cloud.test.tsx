// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {createClient} from '@supabase/supabase-js';
import {useCloud,type CloudConnection} from './cloud';
import {emptyState} from './domain';
import {useAllTournamentScores} from './useAllTournamentScores';
import {prepareGroupTournament} from './group-initial-tournament';
import {tournamentName} from './tournament-name';
vi.mock('@supabase/supabase-js',()=>({createClient:vi.fn()}));
vi.mock('./group-initial-tournament',()=>({prepareGroupTournament:vi.fn(async()=>{})}));
let root:Root,host:HTMLDivElement,cloud:CloudConnection,rpc:ReturnType<typeof vi.fn>,from:ReturnType<typeof vi.fn>,channel:ReturnType<typeof vi.fn>,assign:ReturnType<typeof vi.fn>;
const token='a'.repeat(64),id='11111111-1111-4111-8111-111111111111',onState=vi.fn();
beforeEach(()=>{
 (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
 vi.stubEnv('VITE_SUPABASE_URL','');vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','');
 localStorage.clear();sessionStorage.clear();localStorage.setItem('janroku-cloud-config',JSON.stringify({url:'https://test.supabase.co',key:'sb_publishable_test'}));
 vi.spyOn(history,'replaceState').mockImplementation(()=>{});
 assign=vi.fn();vi.stubGlobal('location',{hash:'#group='+token+'&room='+id,origin:'https://example.com',pathname:'/majan_score/',assign});
 rpc=vi.fn(async(name:string)=>({data:name==='jr_group_status'?{version:1}:name==='jr_group_info'?{name:'仲間の雀録',id}:name==='jr_group_room'?{id,state:{...structuredClone(emptyState),name:'仲間の大会'},version:1,updated_at:'date',deleted_at:null}:name==='jr_group_create'?{room_id:id}:[],error:null}));
 from=vi.fn(()=>{throw Error('Public tables must not be used in group mode');});channel=vi.fn(()=>{throw Error('Group credentials must not be sent to Realtime');});
 vi.mocked(createClient).mockReturnValue({rpc,from,channel} as unknown as ReturnType<typeof createClient>);
 host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();vi.unstubAllEnvs();vi.restoreAllMocks();vi.clearAllMocks();});
async function mount(){function Example(){cloud=useCloud(onState);return null;}await act(async()=>root.render(<Example/>));}
it('opens a short URL read-only and blocks writes before issuing requests',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?room='+id;await mount();expect(cloud.readOnly).toBe(true);expect(cloud.groupName).toBe('仲間の雀録');expect(vi.mocked(createClient).mock.calls.at(-1)?.[2]?.global?.headers).toEqual({'x-janroku-view':'a7K9m2Ab_cD-1234'});
 rpc.mockClear();await expect(cloud.saveRemote(emptyState,emptyState)).rejects.toThrow('READ_ONLY');await expect(cloud.createRoom(emptyState)).rejects.toThrow('READ_ONLY');await expect(cloud.renameRoom(id,'変更')).rejects.toThrow('READ_ONLY');expect(rpc).not.toHaveBeenCalled();expect(cloud.shareURL()).not.toContain('group=');expect(cloud.shareURL()).not.toContain('edit');
});
it('creates one shared URL that carries access without browser-specific permissions',async()=>{
 await mount();const url=await cloud.createGroup('新しい仲間');
 expect(url).toMatch(/^https:\/\/example.com\/majan_score\/#group=[a-f0-9]{64}$/);
 expect(url).not.toMatch(/edit=|project=|key=|room=/);
 expect(rpc.mock.calls.some(([name])=>name==='jr_group_short_link')).toBe(false);
});
it('initializes the date name only for a newly issued group URL and never reapplies it after success',async()=>{await mount();await cloud.createGroup('新しい仲間');expect(prepareGroupTournament).toHaveBeenCalledTimes(1);expect(vi.mocked(prepareGroupTournament).mock.calls[0][4]).toMatch(/^\d{4}\/\d{2}\/\d{2}（[日月火水木金土]）麻雀会$/);await cloud.createGroup('新しい仲間');expect(prepareGroupTournament).toHaveBeenCalledTimes(1);});
it('reuses the same automatically named creation after an uncertain response instead of creating another suffix',async()=>{
 await mount();const base=tournamentName('2026-11-01'),newId='22222222-2222-4222-8222-222222222222';let attempts=0;
 rpc.mockImplementation(async(name:string,args?:{initial_state?:typeof emptyState})=>{
  if(name==='jr_group_index')return {data:[{room_id:id,version:2,updated_at:'date'}],error:null};
  if(name==='jr_group_room')return {data:{id,state:{...structuredClone(emptyState),name:base},version:2,updated_at:'date',deleted_at:null},error:null};
  if(name==='jr_group_tournament_create'){attempts++;return attempts===1?{data:null,error:{message:'offline'}}:{data:{id:newId,state:args!.initial_state,version:1,updated_at:'date',deleted_at:null},error:null};}
  return {data:[],error:null};
 });
 await act(async()=>{await expect(cloud.createRoom({...structuredClone(emptyState),name:base},'2026-11-01')).rejects.toThrow();});
 await act(async()=>{await cloud.createRoom({...structuredClone(emptyState),name:base+'③'},'2026-11-01');});
 const calls=rpc.mock.calls.filter(([name])=>name==='jr_group_tournament_create') as unknown as [string,{request_id:string;initial_state:typeof emptyState}][];
 expect(calls[0][1].initial_state.name).toBe(base+'②');expect(calls[1][1].initial_state.name).toBe(base+'②');expect(calls[1][1].request_id).toBe(calls[0][1].request_id);
});
it('uses scoped headers and APIs, never public history or Realtime, and preserves the capability in shared URLs',async()=>{await mount();expect(vi.mocked(createClient).mock.calls.at(-1)?.[2]?.global?.headers).toEqual({'x-janroku-group':token});expect(cloud.groupMode).toBe(true);expect(cloud.groupName).toBe('仲間の雀録');expect(cloud.room?.state.name).toBe('仲間の大会');expect(from).not.toHaveBeenCalled();expect(channel).not.toHaveBeenCalled();expect(rpc.mock.calls.every(([name])=>name.startsWith('jr_group_'))).toBe(true);expect(new URLSearchParams(new URL(cloud.shareURL()).hash.slice(1)).get('group')).toBe(token);});
it('never constructs a client for an invalid capability',async()=>{location.hash='#group=bad';await mount();expect(createClient).not.toHaveBeenCalled();expect(cloud.client).toBeNull();expect(cloud.groupError).toBeTruthy();});
it('keeps a failed creation retry idempotent and returns the URL only after confirmed creation',async()=>{await mount();rpc.mockImplementation(async(name:string)=>name==='jr_group_create'?{data:null,error:{message:'offline'}}:{data:{},error:null});await expect(cloud.createGroup('新しい仲間')).rejects.toThrow();const first=rpc.mock.calls.find(([name])=>name==='jr_group_create') as unknown as [string,{request_id:string;access_token:string}];expect(assign).not.toHaveBeenCalled();rpc.mockImplementation(async()=>({data:{room_id:id},error:null}));const url=await cloud.createGroup('新しい仲間');const last=rpc.mock.calls.filter(([name])=>name==='jr_group_create').at(-1) as unknown as [string,{request_id:string;access_token:string}];expect(last[1].request_id).toBe(first[1].request_id);expect(last[1].access_token).toBe(first[1].access_token);expect(url).toContain('#group='+first[1].access_token);expect(assign).not.toHaveBeenCalled();});

it('works without session storage and keeps in-memory retries stable',async()=>{await mount();const storage=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('blocked');});const save=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('blocked');});const clear=vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw Error('blocked');});try{rpc.mockImplementation(async()=>({data:null,error:{message:'offline'}}));await expect(cloud.createGroup('保存制限のあるブラウザ')).rejects.toThrow('再試行');const first=rpc.mock.calls.filter(([name])=>name==='jr_group_create').at(-1) as unknown as [string,{request_id:string;access_token:string}];rpc.mockImplementation(async()=>({data:{room_id:id},error:null}));const url=await cloud.createGroup('保存制限のあるブラウザ');const second=rpc.mock.calls.filter(([name])=>name==='jr_group_create').at(-1) as unknown as [string,{request_id:string;access_token:string}];expect(second[1].request_id).toBe(first[1].request_id);expect(second[1].access_token).toBe(first[1].access_token);expect(url).toContain(first[1].access_token);}finally{storage.mockRestore();save.mockRestore();clear.mockRestore();}});
it('ignores damaged pending storage and gives actionable rate-limit and permission errors',async()=>{await mount();const storage=vi.spyOn(Storage.prototype,'getItem').mockReturnValue('{invalid-json');try{rpc.mockImplementation(async()=>({data:{error:'RATE_LIMIT'},error:null}));await expect(cloud.createGroup('テスト')).rejects.toThrow('1分');rpc.mockImplementation(async()=>({data:null,error:{code:'42501',message:'private detail'}}));await expect(cloud.createGroup('テスト')).rejects.toThrow('GROUP_PERMISSION_DENIED');expect(assign).not.toHaveBeenCalled();}finally{storage.mockRestore();}});

it('recovers the same URL if the creation form is submitted again after success',async()=>{await mount();const first=await cloud.createGroup('同じ仲間');const request=rpc.mock.calls.filter(([name])=>name==='jr_group_create').at(-1) as unknown as [string,{request_id:string;access_token:string}];const second=await cloud.createGroup('同じ仲間');const retry=rpc.mock.calls.filter(([name])=>name==='jr_group_create').at(-1) as unknown as [string,{request_id:string;access_token:string}];expect(second).toBe(first);expect(retry[1].request_id).toBe(request[1].request_id);expect(retry[1].access_token).toBe(request[1].access_token);});
it('blocks the cached workspace when foreground refresh detects that group access was revoked',async()=>{
 vi.useFakeTimers();try{await mount();expect(cloud.groupError).toBe('');const original=rpc.getMockImplementation()!;rpc.mockImplementation(async(name:string)=>name==='jr_group_index'?{data:null,error:{code:'42501',message:'GROUP_NOT_FOUND'}}:original(name));await act(async()=>vi.advanceTimersByTimeAsync(15000));expect(cloud.groupError).toContain('アクセスできません');}finally{await act(async()=>root.unmount());vi.useRealTimers();root=createRoot(host);}
});

it('uses one shared index request per unchanged foreground cycle and detects another device update',async()=>{
 vi.useFakeTimers();let version=1,visibility='visible';
 const visible=vi.spyOn(document,'visibilityState','get').mockImplementation(()=>visibility as DocumentVisibilityState);
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_index'?{data:[{room_id:id,version,updated_at:'date'}],error:null}:name==='jr_group_room'?{data:{id,version,state:{...structuredClone(emptyState),name:'大会'+version},updated_at:'date',deleted_at:null},error:null}:original(name));
 let scores:ReturnType<typeof useAllTournamentScores>;
 function Example(){cloud=useCloud(onState);scores=useAllTournamentScores(cloud,true);return null;}
 try{
  await act(async()=>root.render(<Example/>));
  expect(rpc.mock.calls.filter(([name])=>name==='jr_group_room')).toHaveLength(1);
  rpc.mockClear();onState.mockClear();const before=scores!.state;
  await act(async()=>vi.advanceTimersByTimeAsync(60000));
  expect(rpc.mock.calls.map(([name])=>name)).toEqual(Array(4).fill('jr_group_index'));
  expect(onState).not.toHaveBeenCalled();expect(scores!.state).toBe(before);
  visibility='hidden';await act(async()=>document.dispatchEvent(new Event('visibilitychange')));rpc.mockClear();
  await act(async()=>vi.advanceTimersByTimeAsync(60000));expect(rpc).not.toHaveBeenCalled();
  version=2;visibility='visible';await act(async()=>document.dispatchEvent(new Event('visibilitychange')));
  expect(cloud.room?.version).toBe(2);expect(scores!.state).not.toBe(before);
  expect(rpc.mock.calls.filter(([name])=>name==='jr_group_room')).toHaveLength(1);
  expect(rpc.mock.calls.filter(([name])=>name==='jr_group_changes')).toHaveLength(1);
 }finally{await act(async()=>root.unmount());visible.mockRestore();vi.useRealTimers();root=createRoot(host);}
});
it('recovers availability after a network failure without remounting or creating a group',async()=>{
 const original=rpc.getMockImplementation()!;let offline=true;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_status'&&offline?{data:null,error:{message:'Failed to fetch'}}:original(name));
 await mount();expect(cloud.groupAvailable).toBe(false);expect(cloud.groupCreationError).toContain('GROUP_CONNECTION_FAILED');
 offline=false;await act(async()=>{expect(await cloud.checkGroupAvailability()).toBe(true);});
 expect(cloud.groupAvailable).toBe(true);expect(cloud.groupCreationError).toBe('');
 expect(rpc.mock.calls.some(([name])=>name==='jr_group_create')).toBe(false);
});
it.each([['PGRST202','GROUP_API_UNAVAILABLE'],['42501','GROUP_PERMISSION_DENIED']])('explains unavailable status %s without exposing server details',async(code,label)=>{
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_status'?{data:null,error:{code,message:'private server detail'}}:original(name));
 await mount();expect(cloud.groupAvailable).toBe(false);expect(cloud.groupCreationError).toContain(label);expect(cloud.groupCreationError).not.toContain('private server detail');
});
it('handles a rejected status request and supports retry',async()=>{
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>{if(name==='jr_group_status')throw Error('offline');return original(name);});
 await mount();expect(cloud.groupCreationError).toContain('GROUP_CONNECTION_FAILED');
 rpc.mockImplementation(original);await act(async()=>{await cloud.checkGroupAvailability();});expect(cloud.groupAvailable).toBe(true);
});
it('ignores an older failed availability response after a newer retry succeeds',async()=>{
 await mount();const original=rpc.getMockImplementation()!;
 let failFirst!:(value:{data:null;error:{message:string}})=>void;
 rpc.mockImplementation((name:string)=>name==='jr_group_status'?new Promise(resolve=>{failFirst=resolve;}):original(name));
 let first!:Promise<boolean>;
 await act(async()=>{first=cloud.checkGroupAvailability();});
 rpc.mockImplementation(original);
 await act(async()=>{await cloud.checkGroupAvailability();});
 await act(async()=>{failFirst({data:null,error:{message:'offline'}});await first;});
 expect(cloud.groupAvailable).toBe(true);expect(cloud.groupCreationError).toBe('');
});
it('restores a creator from the pending creation only after server validation for the current short link',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?room='+id;
 sessionStorage.setItem('jr-pending-group:https://test.supabase.co',JSON.stringify({ready:true,token}));
 await mount();expect(cloud.readOnly).toBe(false);
 expect(vi.mocked(createClient).mock.calls.some(([, ,options])=>options?.global?.headers?.['x-janroku-group']===token&&options?.global?.headers?.['x-janroku-view']==='a7K9m2Ab_cD-1234')).toBe(true);
 expect(cloud.shareURL()).toBe('https://example.com/majan_score/#group='+token);
});
it('never restores a creator token rejected for another short link',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?room='+id;
 sessionStorage.setItem('jr-pending-group:https://test.supabase.co',JSON.stringify({ready:true,token}));
 vi.mocked(createClient).mockImplementation((_url,_key,options)=>{
  const withEditor=!!options?.global?.headers?.['x-janroku-group'];
  return {rpc:withEditor?vi.fn(async()=>({data:null,error:{code:'42501',message:'GROUP_NOT_FOUND'}})):rpc,from,channel} as unknown as ReturnType<typeof createClient>;
 });
 await mount();expect(cloud.readOnly).toBe(true);expect(cloud.shareURL()).not.toContain('group=');
});
it('normalizes old editing invitations to the same shared URL without stripping access',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?edit='+token;
 await mount();expect(cloud.readOnly).toBe(false);
 expect(cloud.shareURL()).toBe('https://example.com/majan_score/#group='+token);
 expect(history.replaceState).toHaveBeenCalledWith(null,'','https://example.com/majan_score/#group='+token);
});
it('returns an editing URL with both browser stores blocked',async()=>{
 await mount();const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_short_link'?{data:{short_id:'a7K9m2Ab_cD-1234'},error:null}:original(name));
 const get=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('blocked');});
 const set=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('blocked');});
 try{const url=await cloud.createGroup('新しい仲間');expect(url).toMatch(/#group=[a-f0-9]{64}$/);}finally{get.mockRestore();set.mockRestore();}
});
it('opens the same shared URL in a fresh browser with no saved editing access and permits participant writes',async()=>{
 await mount();const url=await cloud.createGroup('仲間');
 await act(async()=>root.unmount());root=createRoot(host);
 localStorage.clear();sessionStorage.clear();location.hash=new URL(url).hash;
 vi.stubEnv('VITE_SUPABASE_URL','https://test.supabase.co');vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','sb_publishable_test');
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_list'?{data:[{id,name:'仲間',version:1,updated_at:'date',deleted_at:null,players:0,games:0}],error:null}:name==='jr_group_apply'?{data:{id,state:emptyState,version:2,updated_at:'date',deleted_at:null},error:null}:original(name));
 const get=vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('blocked');});
 const set=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('blocked');});
 try{
  await mount();expect(cloud.readOnly).toBe(false);expect(cloud.shareURL()).toBe(url);
  const access=new URLSearchParams(new URL(url).hash.slice(1)).get('group');
  expect(vi.mocked(createClient).mock.calls.at(-1)?.[2]?.global?.headers).toEqual({'x-janroku-group':access});
  const base=cloud.room!.state;await act(async()=>{await cloud.saveRemote({...base,players:[...base.players,{id:'p1',name:'新しい参加者'}]},base);});
  expect(rpc.mock.calls.some(([name])=>name==='jr_group_apply')).toBe(true);
 }finally{get.mockRestore();set.mockRestore();}
});
it('lets a fresh browser write through an existing short URL after shared writing is enabled',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?room='+id;
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_links_status'?{data:{version:1,shared_writes:true},error:null}:name==='jr_group_apply'?{data:{id,state:emptyState,version:2,updated_at:'date',deleted_at:null},error:null}:original(name));
 await mount();expect(cloud.readOnly).toBe(false);
 expect(cloud.shareURL()).toBe('https://example.com/majan_score/#/g/a7K9m2Ab_cD-1234');
 expect(vi.mocked(createClient).mock.calls.at(-1)?.[2]?.global?.headers).toEqual({'x-janroku-view':'a7K9m2Ab_cD-1234'});
 const base=cloud.room!.state;await act(async()=>{await cloud.saveRemote({...base,players:[{id:'p1',name:'誰でも参加'}]},base);});
 expect(rpc.mock.calls.some(([name])=>name==='jr_group_apply')).toBe(true);
});
it('uses the same short shared URL for legacy editing invitations and new groups',async()=>{
 location.hash='#/g/a7K9m2Ab_cD-1234?edit='+token;
 const original=rpc.getMockImplementation()!;
 rpc.mockImplementation(async(name:string)=>name==='jr_group_links_status'?{data:{version:1,shared_writes:true},error:null}:name==='jr_group_short_link'?{data:{short_id:'a7K9m2Ab_cD-1234'},error:null}:original(name));
 await mount();const shared='https://example.com/majan_score/#/g/a7K9m2Ab_cD-1234';
 expect(cloud.shareURL()).toBe(shared);expect(history.replaceState).toHaveBeenCalledWith(null,'',shared);
 expect(await cloud.createGroup('仲間')).toBe(shared);
});
