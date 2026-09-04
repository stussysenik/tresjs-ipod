export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',

  modules: [
    '@tresjs/nuxt',
    '@pinia/nuxt',
  ],

  tres: {
    devtools: true,
  },

  app: {
    head: {
      title: 'iPod Studio — TresJS',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'iPod Classic — interactive 3D studio built with TresJS + Nuxt' },
      ],
    },
  },

  css: ['~/assets/css/main.css'],

  typescript: {
    strict: true,
  },

  devtools: { enabled: false },
})
