// Runs before every build. Prints whether the Supabase settings are present
// (never their values) so problems show up clearly in the Netlify deploy log.
const onNetlify = process.env.NETLIFY === 'true';
const checks = [
  ['VITE_SUPABASE_URL', (v) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(v), 'should look like https://abcdefgh.supabase.co'],
  ['VITE_SUPABASE_ANON_KEY', (v) => v.length > 30 && !/\s/.test(v) && !v.startsWith('sb_secret_'), 'should be the long anon / publishable key (not the secret key)'],
];

let problems = 0;
console.log('\n=== Build V8: checking Supabase settings ===');
for (const [name, ok, hint] of checks) {
  const raw = process.env[name];
  if (raw === undefined) {
    console.log(`  ${name}: MISSING. Add it in Netlify > Site configuration > Environment variables (scope must include Builds).`);
    problems++;
  } else if (!ok(raw.trim().replace(/^["']|["']$/g, ''))) {
    console.log(`  ${name}: present (${raw.length} characters) but looks wrong: it ${hint}.`);
    problems++;
  } else {
    console.log(`  ${name}: OK (${raw.length} characters)`);
  }
}
const similar = Object.keys(process.env).filter((k) => /SUPABASE/i.test(k) && !checks.some(([n]) => n === k));
if (similar.length) console.log(`  Found other similar names: ${similar.join(', ')}. Check the spelling matches exactly.`);
console.log('============================================\n');

if (problems && onNetlify) {
  console.error('Build stopped: fix the Supabase settings above, then redeploy.');
  process.exit(1);
}
