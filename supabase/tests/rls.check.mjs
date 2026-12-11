/**
 * RLS check: calls the Supabase REST API as signed-out, regular and admin
 * users and verifies the policies in supabase/migrations behave as intended.
 *
 * STAGING ONLY. It creates throwaway users (with the service-role key) and
 * deletes them afterwards. It refuses to run against production.
 *
 * Usage:
 *   RLS_TEST_REF=<staging-ref> npm run test:rls
 *
 * Keys are fetched through the Supabase CLI (must be logged in), or supply
 * RLS_TEST_ANON_KEY and RLS_TEST_SERVICE_KEY yourself. Keys are never printed.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

// Projects this script must never touch.
const PRODUCTION_REFS = ['izogogrmawhnildegyug'];

const REF = process.env.RLS_TEST_REF;
if (!REF) {
  console.error('Set RLS_TEST_REF to the staging project ref.');
  process.exit(2);
}
if (PRODUCTION_REFS.includes(REF)) {
  console.error(`Refusing to run against production (${REF}).`);
  process.exit(2);
}
const URL = `https://${REF}.supabase.co`;

let anon = process.env.RLS_TEST_ANON_KEY;
let service = process.env.RLS_TEST_SERVICE_KEY;
if (!anon || !service) {
  const out = execFileSync(
    'supabase',
    ['projects', 'api-keys', `--remote=${REF}`, '-o', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const keys = JSON.parse(out.slice(out.indexOf('[')));
  const find = (re) =>
    keys.find((k) => re.test(`${k.name ?? ''} ${k.type ?? ''} ${k.id ?? ''}`));
  anon = (find(/anon/i) ?? find(/publishable/i))?.api_key;
  service = (find(/service_role/i) ?? find(/secret/i))?.api_key;
}
if (!anon || !service) throw new Error('Could not obtain API keys');
console.log(`Running RLS checks against ${REF}`);

const stamp = Date.now();
const pw = `Test-${stamp}-pw!`;
const mk = (n) => `rls-${n}-${stamp}@example.com`;

async function api(
  path,
  { method = 'GET', key = anon, token, body, headers = {} } = {},
) {
  const res = await fetch(`${URL}${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function createUser(n, app_metadata) {
  const r = await api('/auth/v1/admin/users', {
    method: 'POST',
    key: service,
    body: { email: mk(n), password: pw, email_confirm: true, app_metadata },
  });
  if (!r.json?.id) throw new Error(`create ${n}: ${JSON.stringify(r.json)}`);
  const s = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: mk(n), password: pw },
  });
  return { id: r.json.id, token: s.json.access_token };
}

const A = await createUser('a');
const B = await createUser('b');
const ADM = await createUser('admin', { role: 'admin' });

let pass = 0,
  fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + detail}`);
};
// A write that RLS blocks either errors (403) or affects 0 rows (200 + []).
const blocked = (r) =>
  r.status === 403 ||
  r.status === 401 ||
  (r.status < 300 && Array.isArray(r.json) && r.json.length === 0);
const allowed = (r) =>
  r.status < 300 && (!Array.isArray(r.json) || r.json.length > 0);

// --- Setup: A creates a recipe with an ingredient and equipment (as owner)
const equip = await api('/rest/v1/equipment', {
  method: 'POST',
  key: service,
  body: { name: `pan-${stamp}` },
});
const equipId = equip.json?.[0]?.id;
const rec = await api('/rest/v1/recipe', {
  method: 'POST',
  token: A.token,
  body: { name: 'A recipe', user_id: A.id },
});
check('A can insert own recipe', allowed(rec), JSON.stringify(rec));
const rid = rec.json?.[0]?.id;
const ing = await api('/rest/v1/recipe_ingredient', {
  method: 'POST',
  token: A.token,
  body: { recipe_id: rid, name: 'flour', position: 0 },
});
check(
  'A can insert ingredient on own recipe',
  allowed(ing),
  JSON.stringify(ing),
);
const iid = ing.json?.[0]?.id;
const re = await api('/rest/v1/recipe_equipment', {
  method: 'POST',
  token: A.token,
  body: { recipe_id: rid, equipment_id: equipId },
});
check('A can insert equipment on own recipe', allowed(re), JSON.stringify(re));

// --- Reads
const anonRead = await api(`/rest/v1/recipe?id=eq.${rid}`);
check(
  'Signed-out visitor can read recipes',
  allowed(anonRead),
  JSON.stringify(anonRead),
);
const anonIng = await api(`/rest/v1/recipe_ingredient?recipe_id=eq.${rid}`);
check(
  'Signed-out visitor can read ingredients',
  allowed(anonIng),
  JSON.stringify(anonIng),
);

// --- Signed-out writes
check(
  'Signed-out cannot insert recipe',
  !allowed(
    await api('/rest/v1/recipe', { method: 'POST', body: { name: 'x' } }),
  ),
);
check(
  'Signed-out cannot update recipe',
  blocked(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      body: { name: 'hacked' },
    }),
  ),
);
check(
  'Signed-out cannot delete recipe',
  blocked(await api(`/rest/v1/recipe?id=eq.${rid}`, { method: 'DELETE' })),
);

// --- B attacks A's data
check(
  'B cannot update A recipe',
  blocked(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: B.token,
      body: { name: 'hacked' },
    }),
  ),
);
check(
  'B cannot delete A recipe',
  blocked(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'DELETE',
      token: B.token,
    }),
  ),
);
check(
  'B cannot reassign A recipe to self',
  blocked(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: B.token,
      body: { user_id: B.id },
    }),
  ),
);
check(
  'B cannot insert recipe as A',
  !allowed(
    await api('/rest/v1/recipe', {
      method: 'POST',
      token: B.token,
      body: { name: 'spoof', user_id: A.id },
    }),
  ),
);
check(
  'B cannot add ingredient to A recipe',
  !allowed(
    await api('/rest/v1/recipe_ingredient', {
      method: 'POST',
      token: B.token,
      body: { recipe_id: rid, name: 'poison', position: 1 },
    }),
  ),
);
check(
  'B cannot update A ingredient',
  blocked(
    await api(`/rest/v1/recipe_ingredient?id=eq.${iid}`, {
      method: 'PATCH',
      token: B.token,
      body: { name: 'hacked' },
    }),
  ),
);
check(
  'B cannot delete A ingredient',
  blocked(
    await api(`/rest/v1/recipe_ingredient?id=eq.${iid}`, {
      method: 'DELETE',
      token: B.token,
    }),
  ),
);
check(
  'B cannot add equipment to A recipe',
  !allowed(
    await api('/rest/v1/recipe_equipment', {
      method: 'POST',
      token: B.token,
      body: { recipe_id: rid, equipment_id: equipId },
    }),
  ),
);
check(
  'B cannot delete A equipment',
  blocked(
    await api(`/rest/v1/recipe_equipment?recipe_id=eq.${rid}`, {
      method: 'DELETE',
      token: B.token,
    }),
  ),
);

// --- Lookup tables: non-admin
check(
  'Regular user cannot add equipment',
  !allowed(
    await api('/rest/v1/equipment', {
      method: 'POST',
      token: A.token,
      body: { name: 'nope' },
    }),
  ),
);
check(
  'Regular user cannot add category',
  !allowed(
    await api('/rest/v1/category', {
      method: 'POST',
      token: A.token,
      body: { name: 'nope' },
    }),
  ),
);
check(
  'Regular user cannot add ingredient',
  !allowed(
    await api('/rest/v1/ingredient', {
      method: 'POST',
      token: A.token,
      body: { name: 'nope', category: 'x' },
    }),
  ),
);
check(
  'Regular user can read categories',
  (await api('/rest/v1/category', { token: A.token })).status === 200,
);

// --- Lookup tables: admin (the case that failed in production)
const ae = await api('/rest/v1/equipment', {
  method: 'POST',
  token: ADM.token,
  body: { name: `tart-${stamp}` },
});
check('Admin can add equipment', allowed(ae), JSON.stringify(ae));
const ac = await api('/rest/v1/category', {
  method: 'POST',
  token: ADM.token,
  body: { name: `cat-${stamp}` },
});
check('Admin can add category', allowed(ac), JSON.stringify(ac));
const cid = ac.json?.[0]?.id;
check(
  'Admin can update category',
  allowed(
    await api(`/rest/v1/category?id=eq.${cid}`, {
      method: 'PATCH',
      token: ADM.token,
      body: { name: `cat2-${stamp}` },
    }),
  ),
);
check(
  'Admin can delete category',
  allowed(
    await api(`/rest/v1/category?id=eq.${cid}`, {
      method: 'DELETE',
      token: ADM.token,
    }),
  ),
);
const ai = await api('/rest/v1/ingredient', {
  method: 'POST',
  token: ADM.token,
  body: { name: `ing-${stamp}`, category: 'x' },
});
check('Admin can add ingredient', allowed(ai), JSON.stringify(ai));

// --- Owner can edit; admin can edit and delete
check(
  'A can update own recipe',
  allowed(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: A.token,
      body: { name: 'A renamed' },
    }),
  ),
);

// --- Bookmarking is an owner write that must not count as an edit
const readUpdatedAt = async () =>
  (await api(`/rest/v1/recipe?id=eq.${rid}&select=updated_at`)).json?.[0]
    ?.updated_at;
const beforeBookmark = await readUpdatedAt();
check(
  'A can bookmark own recipe',
  allowed(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: A.token,
      body: { bookmarked: true },
    }),
  ),
);
check(
  'Bookmarking does not change updated_at',
  !!beforeBookmark && (await readUpdatedAt()) === beforeBookmark,
);
check(
  'A can update own recipe again',
  allowed(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: A.token,
      body: { name: 'A renamed again' },
    }),
  ),
);
check(
  'Editing a recipe still changes updated_at',
  (await readUpdatedAt()) !== beforeBookmark,
);
check(
  'B cannot bookmark A recipe',
  blocked(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: B.token,
      body: { bookmarked: false },
    }),
  ),
);
check(
  'A can update own ingredient',
  allowed(
    await api(`/rest/v1/recipe_ingredient?id=eq.${iid}`, {
      method: 'PATCH',
      token: A.token,
      body: { name: 'sugar' },
    }),
  ),
);
check(
  'A can delete own equipment row',
  allowed(
    await api(`/rest/v1/recipe_equipment?recipe_id=eq.${rid}`, {
      method: 'DELETE',
      token: A.token,
    }),
  ),
);
check(
  'Admin can update A recipe',
  allowed(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'PATCH',
      token: ADM.token,
      body: { name: 'admin edit' },
    }),
  ),
);
check(
  'Admin can delete A recipe',
  allowed(
    await api(`/rest/v1/recipe?id=eq.${rid}`, {
      method: 'DELETE',
      token: ADM.token,
    }),
  ),
);

// --- Shopping list isolation (unchanged policies, sanity check)
const sl = await api('/rest/v1/shopping_list_item', {
  method: 'POST',
  token: A.token,
  body: { user_id: A.id, name: 'milk', purchased: false },
});
check('A can add own shopping item', allowed(sl), JSON.stringify(sl));
const slB = await api('/rest/v1/shopping_list_item', { token: B.token });
check(
  'B cannot see A shopping items',
  slB.status === 200 && slB.json.length === 0,
  JSON.stringify(slB),
);

// --- Shopping list sharing (read-only link)
const rpcShared = (token, who) =>
  api('/rest/v1/rpc/get_shared_shopping_list', {
    method: 'POST',
    token: who,
    body: { p_token: token },
  });

await api('/rest/v1/shopping_list_item', {
  method: 'POST',
  token: A.token,
  body: { user_id: A.id, name: 'eggs', purchased: true },
});

const shareA = await api('/rest/v1/shopping_list_share', {
  method: 'POST',
  token: A.token,
  body: { owner_id: A.id },
});
check('A can create own share', allowed(shareA), JSON.stringify(shareA));
const tokenA = shareA.json?.[0]?.token;
check(
  'Share token is 48 hex chars',
  /^[0-9a-f]{48}$/.test(tokenA ?? ''),
  String(tokenA).length,
);

check(
  'A cannot create a second share',
  !allowed(
    await api('/rest/v1/shopping_list_share', {
      method: 'POST',
      token: A.token,
      body: { owner_id: A.id },
    }),
  ),
);
check(
  'B cannot create a share for A',
  !allowed(
    await api('/rest/v1/shopping_list_share', {
      method: 'POST',
      token: B.token,
      body: { owner_id: A.id },
    }),
  ),
);

const shareAnon = await api('/rest/v1/shopping_list_share');
check(
  'Signed-out cannot read shares',
  shareAnon.status === 401 ||
    shareAnon.status === 403 ||
    (shareAnon.status === 200 && shareAnon.json.length === 0),
  JSON.stringify(shareAnon),
);
const shareB = await api('/rest/v1/shopping_list_share', { token: B.token });
check(
  'B cannot read A share (token stays secret)',
  shareB.status === 200 && shareB.json.length === 0,
  JSON.stringify(shareB),
);

const sharedAnon = await rpcShared(tokenA);
check(
  'Signed-out with token sees A list incl. purchased state',
  sharedAnon.status === 200 &&
    sharedAnon.json.some((i) => i.name === 'eggs' && i.purchased === true) &&
    sharedAnon.json.every((i) => !('user_id' in i)),
  JSON.stringify(sharedAnon),
);
const sharedB = await rpcShared(tokenA, B.token);
check(
  'Signed-in other user with token sees A list',
  sharedB.status === 200 && sharedB.json.length > 0,
  JSON.stringify(sharedB),
);
const sharedBad = await rpcShared('0'.repeat(48));
check(
  'Unknown token returns null',
  sharedBad.status === 200 && sharedBad.json === null,
  JSON.stringify(sharedBad),
);

check(
  'Token holder cannot edit A item',
  blocked(
    await api(`/rest/v1/shopping_list_item?user_id=eq.${A.id}`, {
      method: 'PATCH',
      token: B.token,
      body: { purchased: false },
    }),
  ),
);
// --- Shopping list notes
const noteUrl = `/rest/v1/shopping_list_item?user_id=eq.${A.id}&name=eq.eggs`;
check(
  'A can set a note on own item',
  allowed(
    await api(noteUrl, {
      method: 'PATCH',
      token: A.token,
      body: { note: 'have some at home' },
    }),
  ),
);
check(
  'Note over 200 characters is rejected',
  !allowed(
    await api(noteUrl, {
      method: 'PATCH',
      token: A.token,
      body: { note: 'a'.repeat(201) },
    }),
  ),
);
check(
  'Empty note is rejected (clear it with null)',
  !allowed(
    await api(noteUrl, {
      method: 'PATCH',
      token: A.token,
      body: { note: '' },
    }),
  ),
);
check(
  'B cannot set a note on A item',
  blocked(
    await api(noteUrl, {
      method: 'PATCH',
      token: B.token,
      body: { note: 'not yours' },
    }),
  ),
);
const sharedNote = await rpcShared(tokenA);
check(
  'Token holder sees A notes',
  sharedNote.status === 200 &&
    sharedNote.json.some(
      (i) => i.name === 'eggs' && i.note === 'have some at home',
    ),
  JSON.stringify(sharedNote),
);

// --- Saved shared lists ("Shared with me")
const rpc = (fn, body, who) =>
  api(`/rest/v1/rpc/${fn}`, { method: 'POST', token: who, body: body ?? {} });

check(
  'Signed-out cannot save a shared list',
  blocked(await rpc('follow_shared_shopping_list', { p_token: tokenA })),
);
check(
  'Signed-out cannot list saved lists',
  blocked(await rpc('get_followed_shopping_lists')),
);
const followOwn = await rpc(
  'follow_shared_shopping_list',
  { p_token: tokenA },
  A.token,
);
check(
  'Owner cannot save their own list',
  followOwn.status === 200 && followOwn.json === false,
  JSON.stringify(followOwn),
);
const followBad = await rpc(
  'follow_shared_shopping_list',
  { p_token: '0'.repeat(48) },
  B.token,
);
check(
  'Unknown token cannot be saved',
  followBad.status === 200 && followBad.json === false,
  JSON.stringify(followBad),
);
const followB = await rpc(
  'follow_shared_shopping_list',
  { p_token: tokenA },
  B.token,
);
check(
  'B can save A shared list',
  followB.status === 200 && followB.json === true,
  JSON.stringify(followB),
);
check(
  'Saving twice is fine',
  (await rpc('follow_shared_shopping_list', { p_token: tokenA }, B.token))
    .json === true,
);
const listB = await rpc('get_followed_shopping_lists', null, B.token);
check(
  'B sees exactly the one saved list',
  listB.status === 200 &&
    listB.json.length === 1 &&
    listB.json[0].token === tokenA,
  JSON.stringify(listB),
);
const listA = await rpc('get_followed_shopping_lists', null, A.token);
check(
  'A sees no saved lists (follows are private)',
  listA.status === 200 && listA.json.length === 0,
  JSON.stringify(listA),
);
for (const who of [A, B]) {
  const direct = await api('/rest/v1/shopping_list_follow', {
    token: who.token,
  });
  check(
    'No direct access to the follow table',
    blocked(direct) || direct.status >= 400,
    JSON.stringify(direct),
  );
}
check(
  'A unfollow call does not remove B follow',
  (await rpc('unfollow_shared_shopping_list', { p_token: tokenA }, A.token))
    .status < 300 &&
    (await rpc('get_followed_shopping_lists', null, B.token)).json.length === 1,
);
await rpc('unfollow_shared_shopping_list', { p_token: tokenA }, B.token);
check(
  'B can remove the saved list',
  (await rpc('get_followed_shopping_lists', null, B.token)).json.length === 0,
);
await rpc('follow_shared_shopping_list', { p_token: tokenA }, B.token);

check(
  'B cannot delete A share',
  blocked(
    await api(`/rest/v1/shopping_list_share?owner_id=eq.${A.id}`, {
      method: 'DELETE',
      token: B.token,
    }),
  ),
);
check(
  'A can revoke own share',
  allowed(
    await api(`/rest/v1/shopping_list_share?owner_id=eq.${A.id}`, {
      method: 'DELETE',
      token: A.token,
    }),
  ),
);
const sharedRevoked = await rpcShared(tokenA);
check(
  'Revoked token stops working',
  sharedRevoked.status === 200 && sharedRevoked.json === null,
  JSON.stringify(sharedRevoked),
);

check(
  "Revoking a share removes everyone's saved copy",
  (await rpc('get_followed_shopping_lists', null, B.token)).json.length === 0,
);

// --- create_recipe / update_recipe (atomic recipe writes) ---------------------
const callFn = (fn, body, token) =>
  api(`/rest/v1/rpc/${fn}`, { method: 'POST', token, body });
const getRecipe = async (id) =>
  (await api(`/rest/v1/recipe?id=eq.${id}&select=name,user_id`)).json?.[0];
const ingredientIds = async (id) =>
  (
    await api(`/rest/v1/recipe_ingredient?recipe_id=eq.${id}&select=id`)
  ).json?.map((i) => i.id) ?? [];
const equipmentIds = async (id) =>
  (
    await api(
      `/rest/v1/recipe_equipment?recipe_id=eq.${id}&select=equipment_id`,
    )
  ).json?.map((e) => e.equipment_id) ?? [];
const payload = (name) => ({
  name,
  category_id: null,
  source_url: null,
  image_url: null,
  instructions: [],
  ingredient_section_order: [null],
  instruction_section_order: [],
  servings: 2,
  storage: [],
  notes: null,
  meal_type_id: null,
  occasion_id: null,
});
const ingPayload = (id, name) => ({
  id,
  name,
  quantity: null,
  section: null,
  position: 0,
  ingredient_id: null,
});
// Larger than any real equipment id, so it breaks the foreign key
const BAD_EQUIPMENT_ID = 32767;

const ci1 = randomUUID();
const ci2 = randomUUID();
const createdName = `fn-created-${stamp}`;
const created = await callFn(
  'create_recipe',
  {
    p_recipe: payload(createdName),
    p_ingredients: [ingPayload(ci1, 'a'), ingPayload(ci2, 'b')],
    p_equipment_ids: [equipId],
  },
  A.token,
);
const createdId = created.json;
check(
  'create_recipe returns the new recipe id',
  created.status === 200 && typeof createdId === 'string',
  JSON.stringify(created),
);
check(
  'create_recipe sets user_id from the session',
  (await getRecipe(createdId))?.user_id === A.id,
);
check(
  'create_recipe writes the ingredients and equipment',
  (await ingredientIds(createdId)).length === 2 &&
    (await equipmentIds(createdId)).includes(equipId),
);
check(
  'Signed-out visitor cannot call create_recipe',
  !allowed(
    await callFn('create_recipe', {
      p_recipe: payload(`fn-anon-${stamp}`),
      p_ingredients: [],
      p_equipment_ids: [],
    }),
  ),
);

const rollbackName = `fn-rollback-${stamp}`;
const badCreate = await callFn(
  'create_recipe',
  {
    p_recipe: payload(rollbackName),
    p_ingredients: [ingPayload(randomUUID(), 'x')],
    p_equipment_ids: [BAD_EQUIPMENT_ID],
  },
  A.token,
);
const rolledBack = await api(`/rest/v1/recipe?name=eq.${rollbackName}`);
check(
  'create_recipe rolls back the recipe when equipment fails',
  badCreate.status >= 400 &&
    rolledBack.status === 200 &&
    rolledBack.json.length === 0,
  JSON.stringify({ badCreate, rolledBack }),
);

// Updating: A drops ingredient ci2, keeps ci1 (renamed) and adds ci3
const ci3 = randomUUID();
const updatedName = `fn-updated-${stamp}`;
const updated = await callFn(
  'update_recipe',
  {
    p_recipe_id: createdId,
    p_recipe: payload(updatedName),
    p_ingredients: [ingPayload(ci1, 'a2'), ingPayload(ci3, 'c')],
    p_equipment_ids: [],
  },
  A.token,
);
const afterUpdate = await ingredientIds(createdId);
check(
  'Owner can update_recipe',
  updated.status === 200 && (await getRecipe(createdId))?.name === updatedName,
  JSON.stringify(updated),
);
check(
  'update_recipe deletes removed ingredients, keeps and adds the rest',
  afterUpdate.length === 2 &&
    afterUpdate.includes(ci1) &&
    afterUpdate.includes(ci3) &&
    !afterUpdate.includes(ci2),
  JSON.stringify(afterUpdate),
);
check(
  'update_recipe replaces the equipment links',
  (await equipmentIds(createdId)).length === 0,
);

const otherUpdate = await callFn(
  'update_recipe',
  {
    p_recipe_id: createdId,
    p_recipe: payload(`fn-hijack-${stamp}`),
    p_ingredients: [],
    p_equipment_ids: [],
  },
  B.token,
);
check(
  'B cannot update_recipe on A recipe (nothing changes)',
  otherUpdate.status >= 400 &&
    (await getRecipe(createdId))?.name === updatedName &&
    (await ingredientIds(createdId)).length === 2,
  JSON.stringify(otherUpdate),
);

const failedUpdate = await callFn(
  'update_recipe',
  {
    p_recipe_id: createdId,
    p_recipe: payload(`fn-halfway-${stamp}`),
    p_ingredients: [ingPayload(ci1, 'changed')],
    p_equipment_ids: [BAD_EQUIPMENT_ID],
  },
  A.token,
);
check(
  'update_recipe rolls everything back when equipment fails',
  failedUpdate.status >= 400 &&
    (await getRecipe(createdId))?.name === updatedName &&
    (await ingredientIds(createdId)).length === 2,
  JSON.stringify(failedUpdate),
);

// A second live recipe owned by A, with an ingredient the update must not take
const otherIng = randomUUID();
const otherRecipe = await callFn(
  'create_recipe',
  {
    p_recipe: payload(`fn-other-${stamp}`),
    p_ingredients: [ingPayload(otherIng, 'keep me')],
    p_equipment_ids: [],
  },
  A.token,
);
const otherId = otherRecipe.json;
const stealUpdate = await callFn(
  'update_recipe',
  {
    p_recipe_id: createdId,
    p_recipe: payload(`fn-steal-${stamp}`),
    p_ingredients: [ingPayload(otherIng, 'stolen')],
    p_equipment_ids: [],
  },
  A.token,
);
const otherIngRow = (
  await api(
    `/rest/v1/recipe_ingredient?id=eq.${otherIng}&select=recipe_id,name`,
  )
).json?.[0];
check(
  'update_recipe refuses an ingredient id from another recipe',
  typeof otherId === 'string' &&
    stealUpdate.status >= 400 &&
    (await getRecipe(createdId))?.name === updatedName &&
    otherIngRow?.recipe_id === otherId &&
    otherIngRow?.name === 'keep me',
  JSON.stringify({ stealUpdate, otherIngRow }),
);

const adminName = `fn-admin-${stamp}`;
const adminUpdate = await callFn(
  'update_recipe',
  {
    p_recipe_id: createdId,
    p_recipe: payload(adminName),
    p_ingredients: [ingPayload(ci1, 'a2'), ingPayload(ci3, 'c')],
    p_equipment_ids: [],
  },
  ADM.token,
);
check(
  'Admin can update_recipe on A recipe',
  adminUpdate.status === 200 &&
    (await getRecipe(createdId))?.name === adminName,
  JSON.stringify(adminUpdate),
);
check(
  'Signed-out visitor cannot call update_recipe',
  !allowed(
    await callFn('update_recipe', {
      p_recipe_id: createdId,
      p_recipe: payload(`fn-anon-${stamp}`),
      p_ingredients: [],
      p_equipment_ids: [],
    }),
  ),
);

// --- recipe-images storage bucket (the bucket is created by hand in real
// projects, so make sure it exists on the test project)
await api('/storage/v1/bucket', {
  method: 'POST',
  key: service,
  body: { id: 'recipe-images', name: 'recipe-images', public: true },
});

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const objectPath = (name) => `/storage/v1/object/recipe-images/${name}`;
const upload = async (name, token, upsert = false) => {
  const res = await fetch(`${URL}${objectPath(name)}`, {
    method: 'POST',
    headers: {
      apikey: anon,
      Authorization: `Bearer ${token ?? anon}`,
      'Content-Type': 'image/png',
      ...(upsert ? { 'x-upsert': 'true' } : {}),
    },
    body: png,
  });
  return res.status;
};
const remove = async (name, token) => {
  const res = await fetch(`${URL}${objectPath(name)}`, {
    method: 'DELETE',
    headers: { apikey: anon, Authorization: `Bearer ${token ?? anon}` },
  });
  return `${res.status} ${(await res.text()).slice(0, 120)}`;
};
// Existence is checked by listing the bucket with the service key. That
// bypasses RLS, and unlike a GET it is never served from a cache (a cached
// 200 would make a deleted object look like it still exists).
const exists = async (name) => {
  const res = await fetch(`${URL}/storage/v1/object/list/recipe-images`, {
    method: 'POST',
    headers: {
      apikey: service,
      Authorization: `Bearer ${service}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefix: '', search: name }),
  });
  const items = await res.json();
  return Array.isArray(items) && items.some((item) => item.name === name);
};
// This is how the app serves images: the public URL, no auth.
const publiclyViewable = async (name) =>
  (await fetch(`${URL}/storage/v1/object/public/recipe-images/${name}`))
    .status === 200;

const img1 = `rls-${stamp}-1.png`;
const img2 = `rls-${stamp}-2.png`;

check(
  'Signed-out cannot upload an image',
  (await upload(`rls-${stamp}-anon.png`, null)) >= 400,
);
const upA = await upload(img1, A.token);
check('A can upload an image', upA < 300, `status ${upA}`);
check('Signed-out visitor can view the image', await publiclyViewable(img1));

await remove(img1, B.token);
check('B cannot delete A image', await exists(img1));
await upload(img1, B.token, true);
check('B cannot overwrite A image', await exists(img1));
check('B can upload their own image', (await upload(img2, B.token)) < 300);
await remove(img2, A.token);
check('A cannot delete B image', await exists(img2));

const adminDelete = await remove(img2, ADM.token);
check(
  'Admin can delete another user image',
  !(await exists(img2)),
  adminDelete,
);
const ownerDelete = await remove(img1, A.token);
check('A can delete own image', !(await exists(img1)), ownerDelete);

// --- Cleanup: delete test users and leftover rows (staging only)
await api(`/rest/v1/shopping_list_item?user_id=eq.${A.id}`, {
  method: 'DELETE',
  key: service,
});
await api('/storage/v1/object/recipe-images', {
  method: 'DELETE',
  key: service,
  body: { prefixes: [img1, img2] },
});
// recipe.user_id is ON DELETE SET NULL, so remove test recipes explicitly
await api(`/rest/v1/recipe?name=like.fn-*-${stamp}`, {
  method: 'DELETE',
  key: service,
});
for (const u of [A, B, ADM])
  await api(`/auth/v1/admin/users/${u.id}`, { method: 'DELETE', key: service });
await api(`/rest/v1/equipment?name=like.*-${stamp}`, {
  method: 'DELETE',
  key: service,
});
await api(`/rest/v1/ingredient?name=eq.ing-${stamp}`, {
  method: 'DELETE',
  key: service,
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
