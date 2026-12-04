// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,expect,vi} from 'vitest';
import {GroupAccessPanel} from './GroupAccessPanel';
import type {CloudConnection} from './cloud';
it('offers exactly one shared URL and no separate key or viewing URL',async()=>{
 (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.createElement('div'),root=createRoot(host),url='https://example.com/#group='+('a'.repeat(64)),writeText=vi.fn(async()=>{});
 vi.stubGlobal('navigator',{clipboard:{writeText}});
 const cloud={groupName:'仲間',readOnly:false,shortId:'legacy-short-id',shareURL:()=>url} as unknown as CloudConnection;
 try{
  await act(async()=>root.render(<GroupAccessPanel cloud={cloud}/>));
  expect(host.querySelectorAll('input')).toHaveLength(1);expect(host.querySelector('input')!.value).toBe(url);
  expect(host.querySelector('form')).toBeNull();expect(host.querySelector('details')).toBeNull();
  expect(host.textContent).toContain('誰でも、参加者登録・スコア入力・編集');
  await act(async()=>host.querySelector('button')!.click());expect(writeText).toHaveBeenCalledWith(url);
  await act(async()=>root.render(<GroupAccessPanel cloud={cloud} settings/>));
  expect(host.querySelector('input')!.value).toBe(url);
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals();}
});
