// Sign-in and account creation form behavior.

import { supabaseClient } from './data.js';
import { getReturnPath } from './utils.js';

let signUpMode = false;

// Update labels and fields when switching between sign-in and sign-up.
function setAuthMode(form, enabled) {
  signUpMode = enabled;

  const title = document.querySelector('#auth-title');
  const submit = form.querySelector('.auth-submit');
  const switchButton = document.querySelector('.auth-switch');
  const nameField = document.querySelector('#auth-name-field');
  const emailInput = form.elements.email;
  const message = document.querySelector('.auth-message');

  if (title) title.textContent = signUpMode ? 'Create your account' : 'Welcome back';
  if (submit) submit.textContent = signUpMode ? 'Create account' : 'Sign in';
  if (switchButton) {
    switchButton.textContent = signUpMode
      ? 'Already have an account? Sign in'
      : 'New here? Create an account';
  }
  if (nameField) nameField.hidden = !signUpMode;
  if (signUpMode) emailInput.maxLength = 30;
  else emailInput.removeAttribute('maxlength');
  if (message) message.textContent = '';
}

// Submit credentials to Supabase and handle the result for the current mode.
async function submitAuthForm(form) {
  const message = document.querySelector('.auth-message');
  if (message) message.textContent = 'Working...';

  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  const result = signUpMode
    ? await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: form.elements.name.value.trim() }
      }
    })
    : await supabaseClient.auth.signInWithPassword({ email, password });

  if (result.error) {
    if (message) message.textContent = result.error.message;
    return;
  }

  if (signUpMode && !result.data.session) {
    if (message) {
      message.textContent = 'Check your email to confirm your account, then come back to sign in.';
    }
    return;
  }

  window.location.href = getReturnPath();
}

// Initialize the auth page only when its form is present.
export function initAuth() {
  const form = document.querySelector('#auth-form');
  if (!form) return;

  if (!supabaseClient) {
    const message = document.querySelector('.auth-message');
    if (message) message.textContent = 'Authentication is currently unavailable.';
    return;
  }

  document.querySelector('.auth-switch')?.addEventListener('click', () => {
    setAuthMode(form, !signUpMode);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await submitAuthForm(form);
    } catch (error) {
      const message = document.querySelector('.auth-message');
      if (message) message.textContent = error.message || 'Unable to complete authentication.';
    }
  });
}
