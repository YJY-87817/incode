import { createApp } from "vue";
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import { removeLegacyStorage } from "@/utils/legacyStorage";
import App from "@/App.vue";

import "@fortawesome/fontawesome-free/css/all.css";

import router from "@/router";

import "vuetify/styles";
import { createVuetify } from "vuetify";
import { iconsOptions } from "@/plugins/vuetifyIcons.js";
import { vuetifyTheme } from "@/plugins/themeColors.js";

// 元件 / 指令由 vite-plugin-vuetify 依模板實際使用自動匯入（不要再 import * 全部元件）；
// 圖示改用 SVG，只打包用到的（見 plugins/vuetifyIcons.js）
const vuetify = createVuetify({ icons: iconsOptions, theme: vuetifyTheme });

// Nucleo Icons
import "@/assets/css/nucleo-icons.css";
import "@/assets/css/nucleo-svg.css";

//Bootstrap（CSS 由 Material Kit 內建的 Bootstrap 5.2 提供；5.3 專屬類別見 bootstrap53-utilities.css）
import "bootstrap/dist/js/bootstrap.bundle.min.js";
import "@/assets/css/bootstrap53-utilities.css";
// 網站色票（CSS 變數 --incode-*）
import "@/assets/css/theme.css";
import "bootstrap-icons/font/bootstrap-icons.css";

import materialKit from "@/material-kit";
import axios from "axios";
import { installAuthInterceptor } from "@/api/authInterceptor";
axios.defaults.withCredentials = true;
axios.defaults.baseURL = import.meta.env.VITE_API_BASE_URL;

// 401 處理（登入逾時時清除 Pinia 狀態並導向登入頁），apiClient / pointClient 也使用同一個攔截器
installAuthInterceptor(axios, { redirectWhenAnonymous: true });

removeLegacyStorage();

const app = createApp(App);

const pinia = createPinia();

pinia.use(piniaPluginPersistedstate); //piniaPluginPersist舊版

app.use(pinia);
app.use(router);
app.use(materialKit);
app.use(vuetify);
app.mount("#app");
