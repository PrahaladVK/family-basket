// Security rules tests. Run with: npm run test:rules
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, collection, writeBatch } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-family-basket',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
});
await env.clearFirestore();
let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log('✓', name); };

const mom = env.authenticatedContext('mom').firestore();
const kid = env.authenticatedContext('kid').firestore();
const stranger = env.authenticatedContext('stranger').firestore();
const anon = env.unauthenticatedContext().firestore();
const CODE = 'abcdefghjk23';

await t('owner creates family + own membership in one batch', async () => {
  const b = writeBatch(mom);
  b.set(doc(mom, 'families/f1'), { name: 'Rao family', ownerId: 'mom', inviteCode: CODE });
  b.set(doc(mom, 'families/f1/members/mom'), { name: 'Mom', role: 'owner', code: CODE });
  await assertSucceeds(b.commit());
});
await t('cannot create a family owned by someone else', () =>
  assertFails(setDoc(doc(stranger, 'families/f2'), { name: 'x', ownerId: 'mom', inviteCode: CODE })));
await t('stranger cannot read family, lists or items', async () => {
  await assertFails(getDoc(doc(stranger, 'families/f1')));
  await assertFails(getDocs(collection(stranger, 'families/f1/items')));
  await assertFails(getDocs(collection(stranger, 'families/f1/members')));
  await assertFails(getDocs(collection(anon, 'families/f1/items')));
});
await t('joining with a wrong code fails', () =>
  assertFails(setDoc(doc(stranger, 'families/f1/members/stranger'), { name: 'S', role: 'member', code: 'wrongcode123' })));
await t('joining as someone else fails', () =>
  assertFails(setDoc(doc(stranger, 'families/f1/members/kid'), { name: 'K', role: 'member', code: CODE })));
await t('joining as owner fails', () =>
  assertFails(setDoc(doc(kid, 'families/f1/members/kid'), { name: 'K', role: 'owner', code: CODE })));
await t('joining with the right code works', () =>
  assertSucceeds(setDoc(doc(kid, 'families/f1/members/kid'), { name: 'Kid', role: 'member', code: CODE })));
await t('members can add, edit and tick items', async () => {
  await assertSucceeds(setDoc(doc(kid, 'families/f1/lists/l1'), { name: 'Groceries' }));
  await assertSucceeds(setDoc(doc(kid, 'families/f1/items/i1'), { listId: 'l1', name: 'Milk', done: false, qty: '2' }));
  await assertSucceeds(updateDoc(doc(mom, 'families/f1/items/i1'), { done: true }));
  await assertSucceeds(getDocs(collection(kid, 'families/f1/items')));
});
await t('bad items are rejected', async () => {
  await assertFails(setDoc(doc(kid, 'families/f1/items/i2'), { listId: 'l1', name: '', done: false }));
  await assertFails(setDoc(doc(kid, 'families/f1/items/i3'), { listId: 'l1', name: 'x'.repeat(121), done: false }));
});
await t('stranger cannot write items', () =>
  assertFails(setDoc(doc(stranger, 'families/f1/items/i9'), { listId: 'l1', name: 'Hack', done: false })));
await t('member cannot promote self or change invite code', async () => {
  await assertFails(updateDoc(doc(kid, 'families/f1/members/kid'), { role: 'owner' }));
  await assertFails(updateDoc(doc(kid, 'families/f1'), { inviteCode: 'mynewcode123' }));
});
await t('member can change own name and notification settings', () =>
  assertSucceeds(updateDoc(doc(kid, 'families/f1/members/kid'), { name: 'Kiddo', notify: { items: false } })));
await t('member cannot remove others; owner can', async () => {
  await assertFails(deleteDoc(doc(kid, 'families/f1/members/mom')));
  await assertSucceeds(deleteDoc(doc(mom, 'families/f1/members/kid')));
});
await t('removed member loses access', () => assertFails(getDocs(collection(kid, 'families/f1/items'))));
await t('owner resets invite code; old code stops working', async () => {
  await assertSucceeds(updateDoc(doc(mom, 'families/f1'), { inviteCode: 'brandnewcode99' }));
  await assertFails(setDoc(doc(kid, 'families/f1/members/kid'), { name: 'Kid', role: 'member', code: CODE }));
});
await t('reminders validate repeat values', async () => {
  await assertSucceeds(setDoc(doc(mom, 'families/f1/reminders/r1'), { text: 'Buy milk', at: Date.now(), repeat: 'daily' }));
  await assertFails(setDoc(doc(mom, 'families/f1/reminders/r2'), { text: 'x', at: Date.now(), repeat: 'hourly' }));
});
await t('users can only read their own profile', async () => {
  await assertSucceeds(setDoc(doc(mom, 'users/mom'), { familyId: 'f1' }));
  await assertFails(getDoc(doc(stranger, 'users/mom')));
});

await env.cleanup();
console.log(`\nAll ${passed} rules tests passed.`);
