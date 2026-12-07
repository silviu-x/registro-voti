import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {assertFails,assertSucceeds,initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {deleteDoc,doc,getDoc,runTransaction,setDoc} from 'firebase/firestore';
import {mergeBook} from '../js/sync.js';

const book={v:1,savedAt:0,demo:false,subjects:['Matematica'],grades:[],settings:{cutoff:'2027-01-31',mode:'subjects'}};
const projectId='demo-registro-voti';

test('rules isolate users, reject invalid envelopes, and allow concurrent owner transactions',async()=>{
  const env=await initializeTestEnvironment({projectId,firestore:{rules:await readFile(new URL('../firestore.rules',import.meta.url),'utf8')}});
  try {
    await env.clearFirestore();
    const owner=env.authenticatedContext('owner').firestore();
    const ref=doc(owner,'users/owner');
    const other=env.authenticatedContext('other').firestore();
    const anonymous=env.unauthenticatedContext().firestore();
    for (const client of [other,anonymous]) {
      await assertFails(setDoc(doc(client,'users/owner'),book));
    }
    await assertSucceeds(setDoc(ref,book));
    await assertSucceeds(getDoc(ref));
    for (const client of [other,anonymous]) {
      const denied=doc(client,'users/owner');
      await assertFails(setDoc(denied,{...book,savedAt:1}));
      await assertFails(getDoc(denied));
      await assertFails(deleteDoc(denied));
    }
    await assertFails(setDoc(ref,{...book,savedAt:-1}));
    await assertFails(setDoc(ref,{...book,grades:Array(501).fill(8)}));
    await assertFails(setDoc(ref,{...book,settings:{...book.settings,mode:'altro'}}));
    await assertFails(setDoc(ref,{...book,privateKey:'synthetic'}));

    const change=(client,id)=>runTransaction(client,async tx=>{
      const target=doc(client,'users/owner');
      const current=(await tx.get(target)).data();
      const grade={id,subject:'Matematica',value:8,date:'2026-10-01',type:'Scritto',label:'8',ts:1};
      tx.set(target,mergeBook(current,book,{...book,grades:[grade]}));
    });
    const device=env.authenticatedContext('owner').firestore();
    await Promise.all([change(owner,'web'),change(device,'other-device')]);
    await change(owner,'web');
    assert.deepEqual((await getDoc(ref)).data().grades.map(row=>row.id).sort(),['other-device','web']);
    await assertSucceeds(deleteDoc(ref));
  } finally { await env.cleanup(); }
});
