import { currentCustomer, enterAccount, isAdmin, signOut, usedCoupon, welcomeCoupon } from './customer-account.js';
import { escape, imageURL, money, readStore } from './store.js';

const $ = selector => document.querySelector(selector);
const forms = [$('#login-form'), $('#register-form')];
const error = $('#access-error');
function selectMode(register) {
  forms[0].hidden = register;
  forms[1].hidden = !register;
  $('#access-title').textContent = register ? 'Criar conta' : 'Entrar na conta';
  document.querySelectorAll('[data-access]').forEach(button =>
    button.setAttribute('aria-pressed', String((button.dataset.access === 'register') === register)));
  error.hidden = true;
}
function refresh() {
  if (isAdmin()) { location.replace('admin/index.html'); return; }
  const { appearance, sales } = readStore();
  $('#store-name').textContent = appearance.name;
  $('.access-logo').hidden = !appearance.logo;
  if (appearance.logo) $('.access-logo').src = imageURL(appearance.logo);
  const customer = currentCustomer();
  $('#access').hidden = Boolean(customer);
  $('#customer-profile').hidden = !customer;
  if (!customer) return;
  document.title = 'Minha conta | ' + appearance.name;
  $('#identity').textContent = customer.name + ' · ' + customer.email;
  $('#coupon').textContent = usedCoupon(sales, customer.id) ? 'Cupom de boas-vindas utilizado.' :
    welcomeCoupon + ' · 10% de desconto em uma compra demonstrativa. Informe o código à loja.';
  const purchases = sales.filter(sale => sale.customerId === customer.id).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  $('#purchases').innerHTML = purchases.map(sale => `<li><div><strong>${escape(sale.productName)}</strong><small>${new Date(sale.createdAt).toLocaleDateString('pt-BR')} · ${sale.quantity} un.</small></div><b class="right">${money.format(sale.unitCents * sale.quantity / 100)}</b></li>`).join('') || '<li>Nenhuma compra registrada ainda.</li>';
}
document.querySelectorAll('[data-access]').forEach(button => button.onclick = () => selectMode(button.dataset.access === 'register'));
forms.forEach(form => form.onsubmit = async event => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  error.hidden = true;
  try {
    await enterAccount(form.elements.email.value, form.elements.password.value, form === forms[1] ? form.elements.name.value : null);
    form.reset();
    refresh();
  } catch (failure) {
    error.textContent = failure instanceof DOMException ? 'Não foi possível acessar os dados locais neste navegador.' : failure.message;
    error.hidden = false;
  } finally { button.disabled = false; }
});
$('#logout').onclick = () => { signOut(); selectMode(false); refresh(); };
$('.account-demo').open = location.hash === '#administracao';
window.addEventListener('pageshow', refresh);
window.addEventListener('storage', refresh);
refresh();
