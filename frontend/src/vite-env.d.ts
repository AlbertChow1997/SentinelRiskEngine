/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `true` serves /api from the MSW mocks in src/mocks (development only). */
  readonly VITE_USE_MOCKS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
