import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, ACCOUNTS_ENABLED } from './config.js';

let client = null;
let user = null;
let screen = 'signin';
let epoch = 0;
let busy = false;
let recovery = false;
const el = id => document.getElementById(id);
const dialog = el('account-dialog');
const notify = message => { el('account-message').textContent = message; };
const changed = () => window.dispatchEvent(new CustomEvent('waka-account-change'));
const redirectTo = new URL('/', location.origin).href;

export const accounts = {
  get user() { return user; },
  get ready() { return Boolean(client); },
  show() { paint(); dialog.showModal(); },
  async trips() {
    if (!user) return [];
    const owner = user.id;
    const { data, error } = await client.from('saved_trips').select('id,origin,destination,mode').eq('user_id', owner).order('created_at');
    if (error) throw new Error('We could not load your account trips. Try again.');
    if (user?.id !== owner) return null;
    return data.map(row => ({ cloudId:row.id, key:[row.origin,row.destination,row.mode].join('|'), start:row.origin,end:row.destination,id:row.mode }));
  },
  async save(trip) {
    if (!user) throw new Error('Please sign in again.');
    const { error } = await client.from('saved_trips').insert({user_id:user.id,origin:trip.start,destination:trip.end,mode:trip.id});
    if (error && error.code !== '23505') throw new Error('Your trip could not be saved. Please try again.');
  },
  async remove(trip) {
    if (!user) throw new Error('Please sign in again.');
    const { error } = await client.from('saved_trips').delete().eq('user_id',user.id).eq('origin',trip.start).eq('destination',trip.end).eq('mode',trip.id);
    if (error) throw new Error('Your trip could not be removed. Please try again.');
  }
};

function paint() {
  const signedIn = Boolean(user);
  el('account-trigger').textContent = signedIn ? 'My account' : ACCOUNTS_ENABLED ? 'Sign in / Join Waka' : 'Accounts · soon';
  el('account-unavailable').hidden = Boolean(client);
  el('auth-form').hidden = !client || signedIn && !recovery;
  el('account-profile').hidden = !signedIn || recovery;
  el('account-switches').hidden = !client || signedIn || recovery;
  el('account-provider-options').hidden = !client || signedIn || recovery || screen === 'reset';
  el('account-heading').textContent = recovery ? 'Choose a new password' : signedIn ? 'Your Waka account' : screen === 'signup' ? 'Join the movement.' : screen === 'reset' ? 'Forgot your password?' : 'Good to see you. ↗';
  el('account-email-label').hidden = recovery;
  el('account-email').required = !recovery;
  el('account-password-label').hidden = screen === 'reset' && !recovery;
  el('account-password').required = screen !== 'reset' || recovery;
  el('account-password').minLength = screen === 'signup' || recovery ? 12 : 1;
  el('account-password').autocomplete = screen === 'signup' || recovery ? 'new-password' : 'current-password';
  el('account-name-label').hidden = screen !== 'signup' || signedIn;
  el('account-name').required = screen === 'signup' && !signedIn;
  el('auth-submit').textContent = recovery ? 'Update password' : screen === 'signup' ? 'Create account →' : screen === 'reset' ? 'Send reset link' : 'Sign in →';
  if (signedIn) el('account-email-display').textContent = user.email || '';
}

function mode(next) {
  screen = next; notify(''); el('auth-form').reset(); paint();
  (screen === 'signup' ? el('account-name') : el('account-email')).focus();
}

el('account-trigger').onclick = () => accounts.show();
el('account-close').onclick = () => { el('account-password').value=''; dialog.close(); };
el('show-signin').onclick = () => mode('signin');
el('show-signup').onclick = () => mode('signup');
el('show-reset').onclick = () => mode('reset');
el('account-google').onclick = async () => {
  if (!client || busy) return;
  busy=true; el('account-google').disabled=true; notify('Opening Google…');
  try {
    const { error }=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo}});
    if(error)throw error;
  } catch {notify('Google sign-in could not start. Try again or use your email.');}
  finally {busy=false;el('account-google').disabled=false;}
};

el('auth-form').onsubmit = async event => {
  event.preventDefault();
  if (busy || !client) return;
  busy = true; el('auth-submit').disabled = true; notify('One moment…');
  const email = el('account-email').value.trim();
  const password = el('account-password').value;
  try {
    if (recovery) {
      const { error } = await client.auth.updateUser({password});
      if (error) throw error;
      recovery = false; paint(); notify('Password updated. You are signed in.');
    } else if (screen === 'signup') {
      const { data, error } = await client.auth.signUp({ email,password,options:{emailRedirectTo:redirectTo,data:{display_name:el('account-name').value.trim()}} });
      if (error) throw error;
      notify(data.session ? 'Your account is ready.' : 'Check your email to confirm your account. If you already have an account, sign in or reset your password.');
    } else if (screen === 'reset') {
      const { error } = await client.auth.resetPasswordForEmail(email,{redirectTo});
      if (error) throw error;
      notify('If an account exists for that email, a reset link will arrive shortly.');
    } else {
      const { error } = await client.auth.signInWithPassword({email,password});
      if (error) throw error;
      notify('You’re signed in. Your account trips are ready below.');
    }
  } catch (error) {
    const message = screen === 'signin' ? 'We could not sign you in. Check your email and password, confirm your email, or try a password reset.' : 'We could not complete that request. Please try again shortly.';
    notify(error?.status === 429 ? 'Too many attempts. Please wait before trying again.' : message);
  } finally {
    el('account-password').value = ''; busy=false; el('auth-submit').disabled=false;
  }
};

el('profile-form').onsubmit = async event => {
  event.preventDefault();
  if (!user || busy) return;
  const owner=user.id;
  busy=true; el('profile-save').disabled=true;
  try {
    const { error } = await client.from('profiles').upsert({id:owner,display_name:el('profile-name').value.trim()});
    if (user?.id===owner) notify(error ? 'We could not save your profile. Try again.' : 'Profile saved.');
  } catch {
    if (user?.id===owner) notify('We could not save your profile. Try again.');
  } finally {
    busy=false; el('profile-save').disabled=false;
  }
};
el('account-signout').onclick = async () => {
  if (!client || busy) return;
  const { error }=await client.auth.signOut();
  if(error) {notify('Could not sign out. Please try again.');return;}
  user=null; recovery=false; screen='signin'; epoch++; el('profile-name').value=''; paint(); changed(); notify('Signed out. Guest trips stay on this device.');
};

async function loadProfile() {
  if(!user)return;
  const owner=user.id, turn=epoch;
  el('profile-name').value='';
  const { data,error }=await client.from('profiles').select('display_name').eq('id',owner).maybeSingle();
  if(turn!==epoch || user?.id!==owner)return;
  el('profile-name').value=data?.display_name || user.user_metadata?.display_name || '';
  if(error)notify('Profile could not be loaded. You can try again.');
  if(!error && !data){
    const {error:createError}=await client.from('profiles').upsert({id:owner,display_name:el('profile-name').value.slice(0,80)},{onConflict:'id',ignoreDuplicates:true});
    if(createError && turn===epoch)notify('Your profile could not be created yet. Please try saving it.');
  }
}

export async function initAccounts() {
  paint();
  if (!ACCOUNTS_ENABLED || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;
  // Only a public anon/publishable key belongs in a browser. RLS protects all rows.
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL)) return;
  try {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.1');
    client = createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    client.auth.onAuthStateChange((event,session) => {
      user=session?.user || null; epoch++;
      if(event==='PASSWORD_RECOVERY') recovery=true;
      if(!user) recovery=false;
      paint(); changed();
      // Avoid awaiting Supabase calls inside the auth event's lock.
      setTimeout(()=>{void loadProfile().catch(()=>notify('Profile could not be loaded.'));},0);
      if(recovery && !dialog.open) dialog.showModal();
    });
    const { data,error }=await client.auth.getSession();
    if(error)throw error;
    user=data.session?.user || null; paint(); changed();
    await loadProfile();
  } catch {
    client=null; user=null; paint(); changed(); notify('Account services could not be reached. Journey search is still available.');
  }
}
