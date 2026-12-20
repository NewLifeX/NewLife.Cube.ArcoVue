import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ArcoVue from '@arco-design/web-vue';
import '@arco-design/web-vue/dist/arco.css';
import '@/styles/tokens.css';
import App from './App.vue';
import router from './router';
import cubeApi from './api';
import { applyDarkMode, applyLayoutMode, loadDarkMode, loadLayoutMode } from '@/utils/theme';
import { applyLanguage, loadLanguage } from '@/utils/language';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';
import { applyAuthFragment, parseAuthFragment } from '@/utils/tokenRefresh';

applyDarkMode(loadDarkMode());
applyLayoutMode(loadLayoutMode());
applyLanguage(loadLanguage() || undefined);

// SSO/OAuth 回跳：令牌放在锚点（#token=…），必须在路由守卫判登录之前写入 TokenManager
const authFragment = parseAuthFragment(window.location.hash);
if (authFragment) {
  applyAuthFragment(authFragment, (token) => cubeApi.tokenManager.setToken(token));
  const clean = new URL(window.location.href);
  clean.hash = '';
  window.history.replaceState({}, document.title, clean.toString());
}

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(ArcoVue);

// 令牌失效：共享请求层触发 cube:unauthorized，统一回到登录页并保留回跳地址
window.addEventListener('cube:unauthorized', () => {
  if (isAuthPath(window.location.pathname)) return;
  const target = buildLoginLocation(window.location.pathname + window.location.search);
  void router.push(target);
});

app.mount('#app');

// 路由就绪后再次清理 SSO 回跳片段：首次清理可能被路由导航带回 /home#token=…
void router.isReady().then(() => {
  if (!window.location.hash.includes('token=')) return;
  const clean = new URL(window.location.href);
  clean.hash = '';
  window.history.replaceState({}, document.title, clean.toString());
});
