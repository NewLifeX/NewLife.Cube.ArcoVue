<template>
  <a-config-provider :locale="arcoLocale" :rtl="rtl">
    <router-view />
  </a-config-provider>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import zhCN from '@arco-design/web-vue/es/locale/lang/zh-cn';
import zhTW from '@arco-design/web-vue/es/locale/lang/zh-tw';
import enUS from '@arco-design/web-vue/es/locale/lang/en-us';
import jaJP from '@arco-design/web-vue/es/locale/lang/ja-jp';
import koKR from '@arco-design/web-vue/es/locale/lang/ko-kr';
import deDE from '@arco-design/web-vue/es/locale/lang/de-de';
import frFR from '@arco-design/web-vue/es/locale/lang/fr-fr';
import esES from '@arco-design/web-vue/es/locale/lang/es-es';
import ptPT from '@arco-design/web-vue/es/locale/lang/pt-pt';
import ruRU from '@arco-design/web-vue/es/locale/lang/ru-ru';
import arEG from '@arco-design/web-vue/es/locale/lang/ar-eg';
import { currentLang } from '@/utils/i18n';
import { isRtlLanguage } from '@/utils/language';

/** 组件库内置文案（分页、空态、日期、弹窗按钮）随界面语言切换（J-01） */
const ARCO_LOCALES: Record<string, typeof zhCN> = {
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'en-US': enUS,
  'ja-JP': jaJP,
  'ko-KR': koKR,
  'de-DE': deDE,
  'fr-FR': frFR,
  'es-ES': esES,
  'pt-BR': ptPT,
  'ru-RU': ruRU,
  'ar-SA': arEG,
};

const arcoLocale = computed(() => ARCO_LOCALES[currentLang()] ?? enUS);
/** RTL 语言时同步组件库方向（与 html[dir=rtl] 保持一致） */
const rtl = computed(() => isRtlLanguage(currentLang()));
</script>
