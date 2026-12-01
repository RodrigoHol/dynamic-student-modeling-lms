import { createApp } from "vue";
import { createPinia } from "pinia";
import PrimeVue from "primevue/config";
import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";
import "primeicons/primeicons.css";

import App from "@/App.vue";
import router from "@/router";
import "@/plugins/echarts";
import "@/styles/main.css";

const InstitutionalPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: "#EEF4FC",
      100: "#D6E5F7",
      200: "#AECBEF",
      300: "#7DAEE4",
      400: "#4A8AD4",
      500: "#18529D",
      600: "#14478A",
      700: "#103B73",
      800: "#0D2E5A",
      900: "#092142",
      950: "#05142A",
    },
    colorScheme: {
      light: {
        primary: {
          color: "#18529D",
          inverseColor: "#FFFFFF",
          hoverColor: "#14478A",
          activeColor: "#103B73",
        },
        highlight: {
          background: "#EEF4FC",
          focusBackground: "#D6E5F7",
          color: "#18529D",
          focusColor: "#103B73",
        },
      },
    },
  },
});

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(PrimeVue, {
  theme: {
    preset: InstitutionalPreset,
    options: {
      darkModeSelector: false,
    },
  },
});
app.mount("#app");
