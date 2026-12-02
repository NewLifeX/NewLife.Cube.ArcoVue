import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ArcoVue from '@arco-design/web-vue';
import '@arco-design/web-vue/dist/arco.css';
import App from './App.vue';
import router from './router';
import { applyDarkMode, loadDarkMode } from '@/utils/theme';
import { buildLoginLocation, isAuthPath } from '@/utils/redirect';

applyDarkMode(loadDarkMode());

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
