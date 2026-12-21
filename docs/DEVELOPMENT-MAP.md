# Luma · Карта разработки

21 декабря 2026 · [luma-lang · 9587a7b4](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f) · [Документация](https://github.com/maxmurtazin/luma-lang/blob/9587a7b4b8f280f32274572cc3e1d8573661d73f/docs/cad/README.md) · [Все 25 проектов](https://github.com/maxmurtazin/living-ir-core/blob/main/docs/DEVELOPMENT-MAP.md)

<!-- living-sync:start -->
## Состояние этапов по GitHub

Ревизия main для сверки этапов — [9587a7b4](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f). Статус в main и открытые PR учитываются отдельно. Решение о выпуске требует протокола.

Структурный анализ дополняет интерпретатор. В исходниках есть проверка переноса масштабов радиуса между концами решётки. Сборка установщика требует отдельной сверки.

**Следующая проверка** — Передать два разных масштаба из Luma, сверить оба конца в предпросмотре Studio и после повторного открытия проекта.

| Этап | В main | Открытые PR |
|---|---|---|
| LUMA-013 · 0.1.3 · Интерпретатор | [В коде](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f) | — |
| S0-S1 · S0–S1 · Структура | [В коде](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f) | — |
| CAD · Градиент радиуса | [В коде](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f) | — |
| Luma Structural Core S2: validated and durable edits | Нет подтверждения | [Draft #1](https://github.com/maxmurtazin/luma-lang/pull/1) |

<!-- living-sync:end -->

## Исходный обзор от 21 декабря 2026 года

Структурный анализ дополняет интерпретатор. В исходниках есть проверка переноса масштабов радиуса между концами решётки. Сборка установщика требует отдельной сверки.

## От реализации к следующей проверке

Схема показывает выбранные этапы разработки. Пунктир обозначает предлагаемую работу. Допуск к выпуску определяется отдельным протоколом.

```mermaid
flowchart TD
  A["0.1.3 · Интерпретатор"] --> B["S0–S1 · Структура"]
  B --> C["CAD · Градиент радиуса"]
  C -.-> D["Повтор в Studio"]
  classDef done fill:#eaf2ff,stroke:#4774bc,color:#112d58
  class A,B,C done
  style D fill:#fff4da,stroke:#c08416,color:#713f12
```

### Следующая проверка

Передать два разных масштаба из Luma, сверить оба конца в предпросмотре Studio и после повторного открытия проекта.

В протоколе указать SHA кода, входной пример, платформу, ожидаемый и фактический результат. Для численного сравнения зафиксировать допуск до прогона.

## История в main

- [9587a7b4](https://github.com/maxmurtazin/luma-lang/commit/9587a7b4b8f280f32274572cc3e1d8573661d73f) · Verify Luma carries Studio endpoint radius scales
- [0b57e75b](https://github.com/maxmurtazin/luma-lang/commit/0b57e75b75e7789922e7986542fbd2b7f9282437) · Propose native graded lattice preview and commit from Luma
- [947a2d3e](https://github.com/maxmurtazin/luma-lang/commit/947a2d3e4e65fda798e932959418fc8220e9fedc) · PL-MAIN-01: consolidate Luma (#41)

## Открытая работа на дату сверки

- [Draft #1](https://github.com/maxmurtazin/luma-lang/pull/1) · Luma Structural Core S2: validated and durable edits

[Текущие PR](https://github.com/maxmurtazin/luma-lang/pulls) · [Текущие Issues](https://github.com/maxmurtazin/luma-lang/issues) · [README](https://github.com/maxmurtazin/luma-lang/blob/9587a7b4b8f280f32274572cc3e1d8573661d73f/README.md)
