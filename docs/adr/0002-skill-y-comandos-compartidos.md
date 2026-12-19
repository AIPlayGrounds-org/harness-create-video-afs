# ADR-0002 · Claude Code y Codex comparten el flujo de producción

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

Los participantes del taller usan Claude Code o Codex. Si cada agente tuviera su propio flujo, las instrucciones divergirían y el resultado dependería de la herramienta.

## Decisión

Ambos agentes usan la misma skill y los mismos comandos del proyecto. El flujo vive una sola vez en `skills/<skill>/` y cada agente tiene un `SKILL.md` mínimo que apunta ahí: `.claude/skills/<skill>/SKILL.md` para Claude Code y `.agents/skills/<skill>/SKILL.md` para Codex. La persona aprueba el storyboard antes de producir.

## Consecuencias

- Una mejora al flujo se escribe una vez y llega a los dos agentes.
- Los dos `SKILL.md` de cada skill deben quedar idénticos.
- El editor y la exportación local siguen funcionando cuando se agota la sesión del agente, porque no dependen de él.
