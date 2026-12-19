const prefix = 'vitraflow-demo-customer:';
const sessionKey = 'vitraflow-demo-role';
export const adminEmail = 'admin@vitraflow.example';
export const welcomeCoupon = 'BEMVINDO10';
export const usedCoupon = (sales, id) => sales.some(sale => sale.customerId === id && sale.coupon === welcomeCoupon);

export function customers() {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix))
    .map(key => JSON.parse(localStorage.getItem(key)))
    .map(({ id, email, name }) => ({ id, email, name }));
}

export const isAdmin = () => sessionStorage.getItem(sessionKey) === 'admin';
export const signOut = () => sessionStorage.removeItem(sessionKey);
export function currentCustomer() {
  const email = sessionStorage.getItem(sessionKey);
  if (!email || email === 'admin') return null;
  const account = JSON.parse(localStorage.getItem(prefix + email));
  return account && { id: account.id, email: account.email, name: account.name };
}

async function verifier(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations: 600000 }, key, 256);
  return Array.from(new Uint8Array(bits)).join(',');
}

export async function enterAccount(email, password, registrationName = null) {
  email = email.trim().toLowerCase();
  if (email === adminEmail && registrationName === null && password === 'PainelDemo1') {
    sessionStorage.setItem(sessionKey, 'admin');
    return;
  }
  const key = prefix + email;
  if (registrationName !== null) {
    const name = registrationName.trim();
    if (!name) throw new Error('Informe seu nome.');
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await verifier(password, salt);
    if (email === adminEmail || localStorage.getItem(key)) throw new Error('Este e-mail já está cadastrado.');
    localStorage.setItem(key, JSON.stringify({ id: crypto.randomUUID(), email, name, salt, hash }));
  } else {
    const account = JSON.parse(localStorage.getItem(key));
    if (!account || await verifier(password, account.salt) !== account.hash) throw new Error('Confira o e-mail e a senha.');
  }
  sessionStorage.setItem(sessionKey, email);
}
