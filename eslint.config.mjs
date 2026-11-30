import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "node_modules/**",
    ".venv/**",
    "ml/**",
    "data/**",
    "03_PowerBI/**",
    "00_PARA_SUBIR/**",
    "01_Datos/**",
    "02_Colab/**",
    "04_Documentacion/**",
    "_recursos/**",
  ]),
]);
