# BASE-01: Descripción general de la base ARES-1

Base permanente situada en Arcadia Planitia (Marte). Año actual: 2061. Tripulación: 6 personas.
La comunicación con la Tierra tiene entre 4 y 24 minutos de retardo en cada sentido, por lo que las emergencias se resuelven en la base con ayuda de ARES, la IA de a bordo.

## Módulos
| Código | Módulo | Volumen (m3) | Consumo (kWh/día) | Prioridad energética |
|---|---|---|---|---|
| M-01 | Puente de mando | 60 | 60 | 2 |
| M-02 | Hábitat | 140 | 90 | 3 |
| M-03 | Enfermería | 45 | 30 | 2 |
| M-04 | Invernadero | 180 | 150 | 4 |
| M-05 | Soporte vital | 70 | 130 | 1 (no se apaga) |
| M-06 | Energía | 55 | 20 | 1 (no se apaga) |
| M-07 | Almacén y taller | 90 | 30 | 5 |
| M-08 | Esclusa de salidas exteriores | 20 | 10 | 4 |

Prioridad 1 es la más alta. Consumo total nominal: 520 kWh/día.

## Conexiones
- M-02 Hábitat conecta con M-01, M-03, M-04 y M-05.
- M-05 Soporte vital conecta con M-06 y M-07.
- M-07 Almacén y taller conecta con M-08.
- Cada conexión tiene una compuerta estanca.

## Estados de un módulo
- **Verde:** todos los valores en rango nominal.
- **Ámbar:** algún valor fuera de rango, sin peligro inmediato.
- **Rojo:** peligro para la tripulación; se activa un protocolo.
