# ADR-002: Arquitectura del proyecto

- **Estado:** Aceptado
- **Fecha:** 2026-12-07
- **Fase:** 1 (F1.1)
- **Evidencia:** El proyecto completo

## Contexto

En este proyecto de aprendizaje se decidio utilizar Modular Monolith para organizar el proyecto por modulos bien separados y definidos dentro de un mismo proceso, dentro de cada uno de esos modulos se utilizara Clean Architecture para organizar el sentido de las dependencias. Aunque no hay ninguna intencion de llevarlo a Microservicios ya que este es simplemente un proyecto de aprendizaje, esta arquitectura, de hacer falta, facilitaria una hipotetica migracion a Microservicios.

La comunicacion entre modulos solamente se hara a traves de una Api (en este caso, una clase o componente facade) que exponga operaciones muy concretas, los modulos no sabran los detalles internos (por ejemplo, como se ejecuta exactamente una transferencia, o un repositorio de otro modulo), simplemente llamaran al servicio publico expuesto y este se encargara de toda la logica interna, esto permite aislar potenciales fallos en un solo modulo. 

## Opciones consideradas

### Layered Architecture

Ya dominada, este es un proyecto de aprendizaje.

### Microservicios

Ya he hecho otros proyectos que utilizan esta arquitectura