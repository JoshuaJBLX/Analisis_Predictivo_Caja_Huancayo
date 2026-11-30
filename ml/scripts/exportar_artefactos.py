"""Reproduce el modelo del C2, compara algoritmos y exporta los artefactos del proyecto.

Uso:
    python ml/scripts/exportar_artefactos.py [--raiz RUTA_DEL_REPOSITORIO]

El dataset se lee SIEMPRE desde 01_Datos/SouthGermanCredit.asc cuando existe.
No se descarga nada de internet. Si las cifras oficiales no coinciden, el script
se detiene antes de escribir cualquier artefacto y muestra la diferencia exacta.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from copy import deepcopy
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    silhouette_score,
)
from sklearn.model_selection import (
    StratifiedKFold,
    cross_val_predict,
    cross_val_score,
    train_test_split,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

SEMILLA = 40129
COSTO_FN, COSTO_FP = 5, 1
UMBRALES = np.round(np.arange(0.05, 0.96, 0.05), 2)
N_CLUSTERS = 3

# ---------------------------------------------------------------------------
# 1. Preparación de datos: IDÉNTICA al cuaderno 02_Colab/C2_...ipynb
# ---------------------------------------------------------------------------

DICCIONARIO = {
    'laufkont': ('estado_cuenta', {1: 'Sin cuenta corriente', 2: 'Saldo negativo (< 0 DM)',
                                   3: 'Saldo 0 a 200 DM', 4: 'Saldo ≥ 200 DM o sueldo'}),
    'moral': ('historial_crediticio', {0: 'Retrasos en el pasado',
                                       1: 'Cuenta crítica / créditos en otras entidades',
                                       2: 'Sin créditos o todos pagados',
                                       3: 'Créditos vigentes al día',
                                       4: 'Todos los créditos de este banco pagados'}),
    'verw': ('proposito', {0: 'Otros', 1: 'Auto nuevo', 2: 'Auto usado', 3: 'Muebles / equipamiento',
                           4: 'Radio / TV', 5: 'Electrodomésticos', 6: 'Reparaciones', 7: 'Educación',
                           8: 'Vacaciones', 9: 'Recapacitación', 10: 'Negocio'}),
    'sparkont': ('ahorro', {1: 'Sin ahorro / desconocido', 2: '< 100 DM', 3: '100 a 500 DM',
                            4: '500 a 1000 DM', 5: '≥ 1000 DM'}),
    'beszeit': ('antiguedad_empleo', {1: 'Desempleado', 2: '< 1 año', 3: '1 a 4 años',
                                      4: '4 a 7 años', 5: '≥ 7 años'}),
    'rate': ('cuota_sobre_ingreso', {1: '≥ 35 %', 2: '25 a 35 %', 3: '20 a 25 %', 4: '< 20 %'}),
    'buerge': ('otros_deudores', {1: 'Ninguno', 2: 'Codeudor', 3: 'Garante'}),
    'wohnzeit': ('anios_residencia', {1: '< 1 año', 2: '1 a 4 años', 3: '4 a 7 años', 4: '≥ 7 años'}),
    'verm': ('patrimonio', {1: 'Sin bienes / desconocido', 2: 'Auto u otro',
                            3: 'Ahorro o seguro de vida', 4: 'Inmueble'}),
    'weitkred': ('otros_planes_pago', {1: 'Con bancos', 2: 'Con tiendas', 3: 'Ninguno'}),
    'wohn': ('vivienda', {1: 'Gratuita', 2: 'Alquilada', 3: 'Propia'}),
    'bishkred': ('n_creditos_banco', {1: '1', 2: '2 a 3', 3: '4 a 5', 4: '6 o más'}),
    'beruf': ('tipo_empleo', {1: 'No calificado no residente / desempleado',
                              2: 'No calificado residente', 3: 'Empleado calificado',
                              4: 'Gerente / independiente / alta calificación'}),
    'pers': ('dependientes', {1: '3 o más', 2: '0 a 2'}),
    'telef': ('telefono', {1: 'No', 2: 'Sí'}),
}
CATEGORICAS = [valor[0] for valor in DICCIONARIO.values()]
NUMERICAS = ['plazo_meses', 'monto_dm', 'edad']

ETIQUETA = {
    'estado_cuenta': 'Cuenta', 'historial_crediticio': 'Historial', 'proposito': 'Propósito',
    'ahorro': 'Ahorro', 'antiguedad_empleo': 'Antigüedad empleo',
    'cuota_sobre_ingreso': 'Cuota/ingreso', 'otros_deudores': 'Otros deudores',
    'anios_residencia': 'Años residencia', 'patrimonio': 'Patrimonio',
    'otros_planes_pago': 'Otros planes de pago', 'vivienda': 'Vivienda',
    'n_creditos_banco': 'N° créditos', 'tipo_empleo': 'Tipo de empleo',
    'dependientes': 'Dependientes', 'telefono': 'Teléfono',
    'plazo_meses': 'Plazo (meses)', 'monto_dm': 'Monto', 'edad': 'Edad',
}


def legible(nombre: str) -> str:
    """Etiqueta legible usada en la gráfica de coeficientes del C2.

    Acepta tanto nombres con prefijo de transformador ('categoricas__...') como
    los nombres limpios acordados con TypeScript ('estado_cuenta_...').
    """
    if '__' in nombre:
        nombre = nombre.split('__', 1)[1]
    for variable in sorted(ETIQUETA, key=len, reverse=True):
        if nombre == variable:
            return ETIQUETA[variable]
        if nombre.startswith(variable + '_'):
            return f'{ETIQUETA[variable]}: {nombre[len(variable) + 1:]}'
    return nombre


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------


def limpiar(objeto: Any) -> Any:
    """Convierte tipos NumPy a tipos JSON nativos y NaN a None."""
    if isinstance(objeto, dict):
        return {str(clave): limpiar(valor) for clave, valor in objeto.items()}
    if isinstance(objeto, (list, tuple)):
        return [limpiar(valor) for valor in objeto]
    if isinstance(objeto, np.integer):
        return int(objeto)
    if isinstance(objeto, np.floating):
        return None if not math.isfinite(float(objeto)) else float(objeto)
    if isinstance(objeto, np.bool_):
        return bool(objeto)
    if isinstance(objeto, float) and not math.isfinite(objeto):
        return None
    return objeto


def escribir_json(ruta: Path, objeto: Any) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with ruta.open('w', encoding='utf-8', newline='\n') as archivo:
        json.dump(limpiar(objeto), archivo, ensure_ascii=False, indent=2, allow_nan=False)
        archivo.write('\n')


def resolver_raiz(argumento: str | None) -> Path:
    """Busca la raíz del proyecto por el archivo 01_Datos/SouthGermanCredit.asc."""
    raiz_arg = Path(argumento).expanduser() if argumento else None
    entorno = os.environ.get('RAIZ_PROYECTO')
    bases: list[Path] = []
    if raiz_arg:
        bases.append(raiz_arg)
    if entorno:
        bases.append(Path(entorno))
    bases.append(Path.cwd())
    bases.extend(Path.cwd().parents)
    try:
        script = Path(__file__).resolve()
        bases.extend([script.parent, *script.parents])
    except NameError:
        pass
    vistas: set[Path] = set()
    for base in bases:
        try:
            candidata = base.resolve()
        except OSError:
            continue
        if candidata in vistas:
            continue
        vistas.add(candidata)
        if (candidata / '01_Datos' / 'SouthGermanCredit.asc').is_file():
            return candidata
    raise FileNotFoundError(
        'No se encontró 01_Datos/SouthGermanCredit.asc. Pasa --raiz RUTA_DEL_PROYECTO '
        'o define la variable de entorno RAIZ_PROYECTO.'
    )


def preparar_datos(ruta_datos: Path) -> tuple[pd.DataFrame, dict[str, list[str]]]:
    crudo = pd.read_csv(ruta_datos, sep=r'\s+')
    if crudo.shape != (1000, 21):
        raise ValueError(f'Se esperaban 1000 filas x 21 columnas; se encontró {crudo.shape}')

    categorias_originales = {
        nombre: [str(categoria) for categoria in mapa.values()]
        for _, (nombre, mapa) in DICCIONARIO.items()
    }

    df = pd.DataFrame({'id_credito': np.arange(1, len(crudo) + 1)})
    for codigo, (nombre, mapa) in DICCIONARIO.items():
        df[nombre] = crudo[codigo].map(mapa)
    df['plazo_meses'] = crudo['laufzeit']
    df['monto_dm'] = crudo['hoehe']
    df['edad'] = crudo['alter']
    # En el original: 1 = buen pagador, 0 = mal pagador. Se invierte para modelar riesgo.
    df['mal_pagador'] = (crudo['kredit'] == 0).astype(int)

    if df[CATEGORICAS].isna().sum().sum() or df[NUMERICAS].isna().sum().sum():
        raise ValueError('Hay códigos no traducidos o valores numéricos nulos; se detiene la exportación.')

    # Agrupación de categorías poco frecuentes, idéntica al C2.
    df['proposito'] = df['proposito'].replace({
        'Negocio': 'Poco frecuentes', 'Radio / TV': 'Poco frecuentes',
        'Vacaciones': 'Poco frecuentes', 'Electrodomésticos': 'Poco frecuentes',
    })
    df['n_creditos_banco'] = df['n_creditos_banco'].replace({
        '4 a 5': '4 o más', '6 o más': '4 o más',
    })
    df['tipo_empleo'] = df['tipo_empleo'].replace({
        'No calificado no residente / desempleado': 'No calificado',
        'No calificado residente': 'No calificado',
    })
    # famges (sexo/estado civil) y gastarb (trabajador extranjero) se excluyen por ética.
    return df, categorias_originales


def construir_pipeline() -> Pipeline:
    preparacion = ColumnTransformer([
        ('categoricas', OneHotEncoder(handle_unknown='ignore'), CATEGORICAS),
        ('numericas', StandardScaler(), NUMERICAS),
    ])
    return Pipeline([('preparacion', preparacion), ('logistica', LogisticRegression(max_iter=3000))])


def elegir_umbral(p_cv: np.ndarray, y: pd.Series) -> tuple[float, list[int]]:
    costos = [
        int(((p_cv < u) & (y == 1)).sum() * COSTO_FN + ((p_cv >= u) & (y == 0)).sum() * COSTO_FP)
        for u in UMBRALES
    ]
    return float(UMBRALES[int(np.argmin(costos))]), costos


def evaluar_probabilidades(p_te: np.ndarray, y_te: pd.Series, umbral: float) -> dict[str, Any]:
    prediccion = (p_te >= umbral).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_te, prediccion).ravel()
    return {
        'umbral': float(umbral),
        'exactitud': float(accuracy_score(y_te, prediccion)),
        'precision': float(precision_score(y_te, prediccion, zero_division=0)),
        'recall': float(recall_score(y_te, prediccion, zero_division=0)),
        'f1': float(f1_score(y_te, prediccion, zero_division=0)),
        'VN': int(tn), 'FP': int(fp), 'FN': int(fn), 'VP': int(tp),
        'costo': int(fn * COSTO_FN + fp * COSTO_FP),
    }


def comparar_modelos(
    modelos: list[tuple[str, Pipeline, dict[str, Any]]],
    X_tr: pd.DataFrame, y_tr: pd.Series, X_te: pd.DataFrame, y_te: pd.Series,
    cv: StratifiedKFold,
) -> list[dict[str, Any]]:
    filas: list[dict[str, Any]] = []
    for nombre, estimador, hiperparametros in modelos:
        canalizacion = clone(estimador)
        auc = cross_val_score(canalizacion, X_tr, y_tr, cv=cv, scoring='roc_auc')
        canalizacion.fit(X_tr, y_tr)
        p_te = canalizacion.predict_proba(X_te)[:, 1]
        p_cv = cross_val_predict(clone(canalizacion), X_tr, y_tr, cv=cv, method='predict_proba')[:, 1]
        umbral, costos_cv = elegir_umbral(p_cv, y_tr)
        metricas = evaluar_probabilidades(p_te, y_te, umbral)
        filas.append({
            'modelo': nombre,
            'hiperparametros': hiperparametros,
            'auc_cv_media': float(auc.mean()),
            'auc_cv_desv': float(auc.std()),
            'auc_cv_pliegues': [float(x) for x in auc],
            'auc_prueba': float(roc_auc_score(y_te, p_te)),
            'umbral_elegido_entrenamiento': umbral,
            'costo_cv_en_umbral': int(costos_cv[int(np.argmin(costos_cv))]) if costos_cv else None,
            'costo_cv_por_umbral': [int(c) for c in costos_cv],
            **metricas,
        })
    return filas


# ---------------------------------------------------------------------------
# 2. Verificación estricta de las cifras oficiales del C2
# ---------------------------------------------------------------------------


def verificar_oficiales(
    auc_cv: np.ndarray, auc_prueba: float, umbral: float, matriz: dict[str, int],
    bandas: dict[str, dict[str, float]], segmentos: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    revisado: dict[str, Any] = {
        'auc_cv_media': round(float(auc_cv.mean()), 3),
        'auc_cv_desv': round(float(auc_cv.std()), 3),
        'auc_prueba': round(float(auc_prueba), 3),
        'umbral': umbral,
        'matriz_confusion': {clave: matriz[clave] for clave in ['VN', 'FP', 'FN', 'VP']},
        'bandas_creditos': [bandas[b]['creditos'] for b in ['Bajo', 'Medio', 'Alto']],
        'bandas_tasa_mal_pago_pct': [round(bandas[b]['tasa_real_mal_pago'] * 100, 1)
                                     for b in ['Bajo', 'Medio', 'Alto']],
        'segmentos_creditos': [segmentos[n]['creditos'] for n in sorted(segmentos)],
    }
    errores: list[str] = []

    def comparar(ruta: str, obtenido: Any, esperado: Any) -> None:
        if isinstance(esperado, float):
            ok = isinstance(obtenido, (int, float)) and abs(float(obtenido) - esperado) < 5e-4
        elif isinstance(esperado, list):
            ok = obtenido == esperado
        else:
            ok = obtenido == esperado
        if not ok:
            errores.append(f'  {ruta}: obtenido={obtenido!r}, esperado={esperado!r}')

    comparar('AUC CV media', revisado['auc_cv_media'], 0.804)
    comparar('AUC CV desviación', revisado['auc_cv_desv'], 0.037)
    comparar('AUC prueba', revisado['auc_prueba'], 0.731)
    comparar('umbral', revisado['umbral'], 0.15)
    comparar('matriz VN/FP/FN/VP', revisado['matriz_confusion'],
             {'VN': 107, 'FP': 103, 'FN': 18, 'VP': 72})
    comparar('bandas (créditos)', revisado['bandas_creditos'], [415, 332, 253])
    comparar('bandas (tasa mal pago %)', revisado['bandas_tasa_mal_pago_pct'], [10.8, 31.0, 60.1])
    comparar('K-Means S1/S2/S3 (créditos)', revisado['segmentos_creditos'], [287, 516, 197])

    if errores:
        raise ValueError(
            'Verificación de cifras oficiales FALLIDA. No se escribió ningún artefacto.\n'
            + '\n'.join(errores)
        )
    return revisado


# ---------------------------------------------------------------------------
# 3. Flujo principal
# ---------------------------------------------------------------------------


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument('--raiz', help='Ruta de la raíz del repositorio (opcional)')
    argumentos = analizador.parse_args()

    raiz = resolver_raiz(argumentos.raiz)
    ruta_datos = raiz / '01_Datos' / 'SouthGermanCredit.asc'
    directorio_artefactos = raiz / 'ml' / 'artifacts'
    directorio_golden = raiz / 'ml' / 'golden'
    print(f'Raíz del proyecto: {raiz}')
    print(f'Dataset: {ruta_datos} (sin conexión a internet)')

    df, categorias_originales = preparar_datos(ruta_datos)
    X = df[CATEGORICAS + NUMERICAS]
    y = df['mal_pagador']
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.30, stratify=y, random_state=SEMILLA)
    cv = StratifiedKFold(5, shuffle=True, random_state=SEMILLA)

    modelo = construir_pipeline()
    auc_cv = cross_val_score(modelo, X_tr, y_tr, cv=cv, scoring='roc_auc')
    modelo.fit(X_tr, y_tr)
    p_te = modelo.predict_proba(X_te)[:, 1]
    p_cv = cross_val_predict(clone(modelo), X_tr, y_tr, cv=cv, method='predict_proba')[:, 1]
    umbral, costos_cv = elegir_umbral(p_cv, y_tr)
    oficial = evaluar_probabilidades(p_te, y_te, umbral)
    estandar = evaluar_probabilidades(p_te, y_te, 0.5)
    auc_prueba = float(roc_auc_score(y_te, p_te))
    costo_base = int(y_te.sum() * COSTO_FN)

    # Puntaje fuera de muestra para los 1 000 créditos (idéntico al C2).
    df['conjunto'] = 'Entrenamiento'
    df.loc[X_te.index, 'conjunto'] = 'Prueba'
    df['prob_mal_pago'] = np.nan
    df.loc[X_tr.index, 'prob_mal_pago'] = p_cv
    df.loc[X_te.index, 'prob_mal_pago'] = p_te
    df['banda_riesgo'] = pd.cut(
        df['prob_mal_pago'], [-0.01, umbral, 0.5, 1.01], labels=['Bajo', 'Medio', 'Alto']
    )
    df['prediccion'] = np.where(df['prob_mal_pago'] >= umbral, 'Riesgo (revisar)', 'Aprobable')
    tabla_bandas = df.groupby('banda_riesgo', observed=True).agg(
        creditos=('id_credito', 'count'),
        tasa_real_mal_pago=('mal_pagador', 'mean'),
        prob_media=('prob_mal_pago', 'mean'),
    ).round(3)
    bandas = {str(b): {
        'creditos': int(tabla_bandas.loc[b, 'creditos']),
        'tasa_real_mal_pago': float(tabla_bandas.loc[b, 'tasa_real_mal_pago']),
        'prob_media': float(tabla_bandas.loc[b, 'prob_media']),
    } for b in tabla_bandas.index}

    # K-Means (idéntico al C2): plazo, log(monto), edad estandarizados.
    seg_vars = pd.DataFrame({
        'plazo_meses': df['plazo_meses'], 'log_monto': np.log(df['monto_dm']), 'edad': df['edad']
    })
    escalador_segmentos = StandardScaler().fit(seg_vars)
    Z = escalador_segmentos.transform(seg_vars)
    codo = []
    for k in range(1, 9):
        temporal = KMeans(n_clusters=k, n_init=10, random_state=SEMILLA).fit(Z)
        codo.append({
            'k': int(k),
            'inercia_wcss': float(temporal.inertia_),
            'silueta': float(silhouette_score(Z, temporal.labels_)) if k > 1 else None,
        })
    km = KMeans(n_clusters=N_CLUSTERS, n_init=10, random_state=SEMILLA).fit(Z)
    df['cluster'] = km.labels_
    perfil = df.groupby('cluster').agg(
        creditos=('id_credito', 'count'), plazo_medio=('plazo_meses', 'mean'),
        monto_medio=('monto_dm', 'mean'), edad_media=('edad', 'mean'),
        tasa_mal_pago=('mal_pagador', 'mean'),
    ).round(2)
    orden = perfil.sort_values('tasa_mal_pago', ascending=False).index
    nombres_cluster = {
        orden[0]: 'S1 · Créditos grandes y largos',
        orden[1]: 'S2 · Jóvenes con créditos pequeños',
        orden[2]: 'S3 · Adultos con créditos pequeños',
    }
    df['segmento'] = df['cluster'].map(nombres_cluster)
    segmentos: dict[str, dict[str, Any]] = {}
    for posicion,cluster in enumerate(orden, start=1):
        nombre = nombres_cluster[cluster]
        segmentos[nombre] = {
            'orden': posicion,
            'cluster': int(cluster),
            'creditos': int(perfil.loc[cluster, 'creditos']),
            'plazo_medio': float(perfil.loc[cluster, 'plazo_medio']),
            'monto_medio': float(perfil.loc[cluster, 'monto_medio']),
            'edad_media': float(perfil.loc[cluster, 'edad_media']),
            'tasa_mal_pago': float(perfil.loc[cluster, 'tasa_mal_pago']),
            'centroide_estandarizado': [float(x) for x in km.cluster_centers_[cluster]],
        }
    segmentos_ordenados = dict(sorted(segmentos.items(), key=lambda par: par[1]['orden']))

    # ---- Verificación: se ejecuta ANTES de escribir cualquier archivo ----
    verificado = verificar_oficiales(auc_cv, auc_prueba, umbral, oficial, bandas, segmentos)
    print('Verificación de cifras oficiales: OK')
    print(json.dumps(verificado, ensure_ascii=False, indent=2))

    # ---- Artefacto: logistica.json ----
    preparacion = modelo.named_steps['preparacion']
    codificador = preparacion.named_transformers_['categoricas']
    escalador = preparacion.named_transformers_['numericas']
    nombres_categoricos = list(codificador.get_feature_names_out(CATEGORICAS))
    categorias_por_feature: dict[str, list[str]] = {}
    posicion = 0
    for columna, categorias in zip(CATEGORICAS, codificador.categories_):
        lista = [str(categoria) for categoria in categorias]
        esperados = [f'{columna}_{categoria}' for categoria in lista]
        if nombres_categoricos[posicion:posicion + len(lista)] != esperados:
            raise ValueError(
                f'El orden de get_feature_names_out no coincide con categories_ en {columna}.'
            )
        categorias_por_feature[columna] = lista
        posicion += len(lista)
    if posicion != len(nombres_categoricos):
        raise ValueError('El número de columnas one-hot no coincide con las categorías.')
    # Se quitan los prefijos 'categoricas__' / 'numericas__' del ColumnTransformer:
    # el esquema acordado usa los nombres del OneHotEncoder y las numéricas solas.
    nombres_transformados = [
        nombre.split('__', 1)[1] for nombre in preparacion.get_feature_names_out()
    ]
    if nombres_transformados != nombres_categoricos + NUMERICAS:
        raise ValueError('El orden de columnas limpias no coincide con one-hot + numéricas.')
    coeficientes = [float(x) for x in modelo.named_steps['logistica'].coef_[0]]
    if len(coeficientes) != len(nombres_transformados):
        raise ValueError('El número de coeficientes no coincide con el número de features transformadas.')

    # Esquema acordado con el equipo de TypeScript: claves superiores exactas.
    # Las categorías originales (antes de agrupar rarías) se conservan dentro de
    # "metricas" para no añadir claves al nivel superior.
    logistica = {
        'version': 1,
        'features_categoricas': CATEGORICAS,
        'features_numericas': NUMERICAS,
        'categorias_por_feature': categorias_por_feature,
        'columnas': nombres_transformados,
        'escalador': {
            'media': {c: float(v) for c, v in zip(NUMERICAS, escalador.mean_)},
            'escala': {c: float(v) for c, v in zip(NUMERICAS, escalador.scale_)},
        },
        'coeficientes': coeficientes,
        'intercepto': float(modelo.named_steps['logistica'].intercept_[0]),
        'umbral': umbral,
        'bandas': {'bajo_max': umbral, 'medio_max': 0.5},
        'costo_fn': COSTO_FN,
        'costo_fp': COSTO_FP,
        'etiquetas': {nombre: legible(nombre) for nombre in nombres_transformados},
        'metricas': {
            'fuente': '02_Colab/C2_CajaHuancayo_RiesgoCrediticio.ipynb',
            'semilla': SEMILLA,
            'modelo': 'LogisticRegression(max_iter=3000)',
            'auc_cv_media': float(auc_cv.mean()),
            'auc_cv_desv': float(auc_cv.std()),
            'auc_prueba': auc_prueba,
            'matriz_confusion': oficial,
            'metricas_umbral_0_5': estandar,
            'costo_aprobar_a_todos': costo_base,
            'ahorro_costo_vs_aprobar_todos': float(1 - oficial['costo'] / costo_base),
            'bandas_detalle': bandas,
            'categorias_originales_por_feature': categorias_originales,
            'odds_ratio': [float(np.exp(x)) for x in coeficientes],
            'exclusiones_eticas': ['famges', 'gastarb'],
            'regla_probabilidad': 'p = sigmoide(intercepto + suma(coeficiente_i * feature_i))',
            'regla_bandas_exacta': 'pd.cut(p, [-0.01, umbral, 0.5, 1.01], labels=[Bajo, Medio, Alto]); '
                                   'right=True => Bajo p<=0.15, Medio 0.15<p<=0.50, Alto p>0.50',
        },
    }

    # ---- Artefacto: kmeans.json (esquema exacto acordado) ----
    kmeans = {
        'version': 1,
        'features': ['plazo_meses', 'log_monto', 'edad'],
        'escalador': {
            'media': {c: float(v) for c, v in zip(seg_vars.columns, escalador_segmentos.mean_)},
            'escala': {c: float(v) for c, v in zip(seg_vars.columns, escalador_segmentos.scale_)},
        },
        'centroides_nombrados': [
            {
                'segmento': nombre,
                'centroide': [float(x) for x in km.cluster_centers_[datos['cluster']]],
            }
            for nombre, datos in segmentos_ordenados.items()
        ],
        'silueta': float(silhouette_score(Z, km.labels_)),
        'inercia': float(km.inertia_),
    }

    # ---- Comparación de algoritmos y búsqueda pequeña de hiperparámetros ----
    configuraciones = [
        ('Regresión logística', construir_pipeline(), {
            'penalty': 'l2', 'C': 1.0, 'solver': 'lbfgs', 'max_iter': 3000, 'class_weight': None,
        }),
        ('Árbol de decisión', Pipeline([
            ('preparacion', deepcopy(preparacion)),
            ('modelo', DecisionTreeClassifier(random_state=SEMILLA)),
        ]), {'criterion': 'gini', 'max_depth': None, 'min_samples_leaf': 1,
             'random_state': SEMILLA, 'class_weight': None}),
        ('Random Forest', Pipeline([
            ('preparacion', deepcopy(preparacion)),
            ('modelo', RandomForestClassifier(n_estimators=300, random_state=SEMILLA, n_jobs=-1)),
        ]), {'n_estimators': 300, 'criterion': 'gini', 'max_depth': None,
             'min_samples_leaf': 1, 'random_state': SEMILLA, 'class_weight': None, 'n_jobs': -1}),
        ('Gradient Boosting', Pipeline([
            ('preparacion', deepcopy(preparacion)),
            ('modelo', GradientBoostingClassifier(random_state=SEMILLA)),
        ]), {'n_estimators': 100, 'learning_rate': 0.1, 'max_depth': 3,
             'subsample': 1.0, 'random_state': SEMILLA}),
    ]
    comparacion = comparar_modelos(configuraciones, X_tr, y_tr, X_te, y_te, cv)

    busqueda = []
    for valor_c in [0.1, 1.0, 10.0]:
        for peso in [None, 'balanced']:
            candidato = clone(modelo).set_params(logistica__C=valor_c, logistica__class_weight=peso)
            auc_opcion = cross_val_score(candidato, X_tr, y_tr, cv=cv, scoring='roc_auc')
            p_cv_opcion = cross_val_predict(clone(candidato), X_tr, y_tr, cv=cv, method='predict_proba')[:, 1]
            u_opcion, costos_opcion = elegir_umbral(p_cv_opcion, y_tr)
            busqueda.append({
                'C': valor_c,
                'class_weight': peso if peso is not None else 'None',
                'auc_cv_media': float(auc_opcion.mean()),
                'auc_cv_desv': float(auc_opcion.std()),
                'umbral_costo_cv': u_opcion,
                'costo_cv_min': int(min(costos_opcion)),
                'configuracion_c2': valor_c == 1.0 and peso is None,
            })

    # Desbalance: umbral por costo vs class_weight='balanced'.
    balanceado = clone(modelo).set_params(logistica__class_weight='balanced')
    balanceado.fit(X_tr, y_tr)
    p_te_balanceado = balanceado.predict_proba(X_te)[:, 1]
    p_cv_balanceado = cross_val_predict(
        clone(balanceado), X_tr, y_tr, cv=cv, method='predict_proba'
    )[:, 1]
    umbral_balanceado, _ = elegir_umbral(p_cv_balanceado, y_tr)
    desbalance = [
        {'estrategia': 'C2: class_weight=None + umbral por costo', **oficial,
         'auc_prueba': auc_prueba},
        {'estrategia': "class_weight='balanced' + umbral 0.50",
         **evaluar_probabilidades(p_te_balanceado, y_te, 0.5),
         'auc_prueba': float(roc_auc_score(y_te, p_te_balanceado))},
        {'estrategia': "class_weight='balanced' + umbral por costo",
         **evaluar_probabilidades(p_te_balanceado, y_te, umbral_balanceado),
         'auc_prueba': float(roc_auc_score(y_te, p_te_balanceado))},
    ]

    metricas_oficiales = {
        'version': 1,
        'fuente': '02_Colab/C2_CajaHuancayo_RiesgoCrediticio.ipynb',
        'semilla': SEMILLA,
        'dataset': 'South German Credit (UCI), 1000 créditos (ver tasa_general_mal_pago)',
        'tasa_general_mal_pago': float(y.mean()),
        'n_entrenamiento': int(len(X_tr)),
        'n_prueba': int(len(X_te)),
        'costos': {'FN': COSTO_FN, 'FP': COSTO_FP,
                   'definicion': 'FN = aprobar a un mal pagador; FP = marcar como riesgo a un buen pagador'},
        'oficiales': {
            'auc_cv_media': float(auc_cv.mean()),
            'auc_cv_desv': float(auc_cv.std()),
            'auc_cv_pliegues': [float(x) for x in auc_cv],
            'auc_prueba': auc_prueba,
            'umbral': umbral,
            'matriz_confusion': oficial,
            'metricas_umbral_0_5': estandar,
            'costo_aprobar_a_todos': costo_base,
            'ahorro_costo_vs_aprobar_todos': float(1 - oficial['costo'] / costo_base),
            'bandas': bandas,
            'kmeans': {
                'creditos_por_segmento': {nombre: datos['creditos']
                                          for nombre, datos in segmentos_ordenados.items()},
                'tasa_mal_pago_por_segmento': {nombre: datos['tasa_mal_pago']
                                               for nombre, datos in segmentos_ordenados.items()},
                'inercia_wcss': float(km.inertia_),
                'silueta_k3': float(silhouette_score(Z, km.labels_)),
            },
            'verificacion': verificado,
        },
        'comparacion_algoritmos': comparacion,
        'hiperparametros': {
            'preprocesamiento': {
                'categoricas': 'OneHotEncoder(handle_unknown="ignore")',
                'numericas': 'StandardScaler()',
            },
            'validacion': {'split': '70/30 estratificado', 'random_state': SEMILLA,
                           'cv': 'StratifiedKFold(5, shuffle=True, random_state=40129)'},
            'modelos': {fila['modelo']: fila['hiperparametros'] for fila in comparacion},
            'kmeans': {'n_clusters': N_CLUSTERS, 'n_init': 10, 'init': 'k-means++',
                       'max_iter': 300, 'random_state': SEMILLA,
                       'features': ['plazo_meses', 'log(monto_dm)', 'edad'], 'standardScaler': True},
        },
        'busqueda_C_class_weight': busqueda,
        'configuracion_por_defecto': 'C=1.0, class_weight=None (la del C2; no se cambia)',
        'desbalance': desbalance,
        'interpretacion': (
            'La regresión logística se conserva como modelo oficial por su interpretabilidad '
            '(coeficientes y odds ratio), su probabilidad fácil de calibrar y su desempeño '
            'comparable con modelos más complejos en una muestra de solo 1000 créditos. '
            'El umbral de costo detecta más malos pagadores que el umbral estándar 0,50.'
        ),
    }

    # ---- Artefacto: perfiles_uci.json ----
    columnas_perfil = ['id_credito'] + CATEGORICAS + NUMERICAS + ['mal_pagador']
    perfiles = df[columnas_perfil].to_dict(orient='records')
    for fila in perfiles:
        fila['id_credito'] = int(fila['id_credito'])
        fila['mal_pagador'] = int(fila['mal_pagador'])
        for columna in NUMERICAS:
            fila[columna] = int(fila[columna])

    # ---- Escritura (solo después de la verificación) ----
    escribir_json(directorio_artefactos / 'logistica.json', logistica)
    escribir_json(directorio_artefactos / 'kmeans.json', kmeans)
    escribir_json(directorio_artefactos / 'perfiles_uci.json', perfiles)
    escribir_json(directorio_artefactos / 'metricas_oficiales.json', metricas_oficiales)

    directorio_golden.mkdir(parents=True, exist_ok=True)
    golden = pd.DataFrame({
        'id_credito': df['id_credito'].astype(int),
        **{columna: df[columna] for columna in CATEGORICAS},
        'plazo_meses': df['plazo_meses'].astype(int),
        'monto_dm': df['monto_dm'].astype(int),
        'edad': df['edad'].astype(int),
        'prob': df['prob_mal_pago'].astype(float),
        # Auditoría A3 (H-07): probabilidad del MODELO FINAL (el que exporta logistica.json)
        # para los 1 000 créditos. `prob` conserva la del C2 (p_cv en entrenamiento, p_te en
        # prueba) y no es reproducible con un único modelo; esta columna sí.
        'prob_modelo_final': modelo.predict_proba(X)[:, 1].astype(float),
        'banda': df['banda_riesgo'].astype(str),
        'segmento': df['segmento'].astype(str),
        'conjunto': df['conjunto'].astype(str),
        'mal_pagador': df['mal_pagador'].astype(int),
    })
    golden.to_csv(
        directorio_golden / 'golden_predicciones.csv', index=False,
        float_format='%.12f', encoding='utf-8', lineterminator='\n',
    )

    print('\nArtefactos escritos:')
    for ruta in sorted(directorio_artefactos.glob('*.json')):
        print(f'  {ruta.relative_to(raiz)}')
    print(f'  {(directorio_golden / "golden_predicciones.csv").relative_to(raiz)}')
    print('\nComparación de algoritmos:')
    resumen = pd.DataFrame([{
        'modelo': fila['modelo'],
        'auc_cv': f"{fila['auc_cv_media']:.3f} ± {fila['auc_cv_desv']:.3f}",
        'auc_prueba': round(fila['auc_prueba'], 3),
        'umbral': fila['umbral_elegido_entrenamiento'],
        'recall': round(fila['recall'], 3),
        'precision': round(fila['precision'], 3),
        'f1': round(fila['f1'], 3),
        'costo': fila['costo'],
    } for fila in comparacion])
    print(resumen.to_string(index=False))


if __name__ == '__main__':
    main()
