# ScanGo

El lenguaje del dominio: cómo se presenta una carta, cómo un comensal pide y retira, y cómo el local recupera a quien no volvió. Si una palabra de este glosario se usa con otro significado en una conversación, gana el glosario.

## Presentación de la carta

**Tema**:
La identidad visual completa de una carta: paleta, tintas, superficies y — en algunos casos — estructura propia.
_Avoid_: skin, plantilla, theme (en conversación de dominio)

**Morfología**:
La estructura con la que se ordena la carta (lista clásica, tablero, historia vertical, grilla editorial…). Un Tema se presenta siempre a través de exactamente una Morfología.
_Avoid_: layout, template, estructura de página

**Paleta**:
Los colores y tintas de un Tema que no traen estructura propia: valen con cualquier Morfología.
_Avoid_: esquema de colores, colorway

**Firma**:
Los rasgos estructurales propios de un Tema (la cancha, las facetas, la doble sombra). Una Firma solo existe con su Morfología pareja; fuera de ella el Tema queda reducido a su Paleta.
_Avoid_: decoración, detalle visual

**Pairing**:
El matrimonio permitido y preferido entre un Tema y las Morfologías con las que puede presentarse. Rige al elegir; un menú ya guardado con una pareja distinta se respeta hasta que el dueño vuelve a elegir.
_Avoid_: combinación válida, compatibilidad

**Exclusión**:
Un par Tema×Morfología prohibido porque su contraste fue medido ilegible. Es un par puntual, no una regla de familia: no se extrapola a otros Temas sin medir.
_Avoid_: caso especial, excepción técnica

**Superficie**:
El fondo inmediato donde vive el texto principal: las tarjetas y contenedores de la carta.
_Avoid_: fondo de tarjeta, background

**Fondo**:
La página detrás de todo, lo que se ve entre Superficie y Superficie.
_Avoid_: fondo de pantalla

**Tinta**:
El color del texto principal, pensado para leerse sobre la Superficie.
_Avoid_: foreground, color de texto (genérico)

**Tinta secundaria**:
El color del texto de apoyo (descripciones, meta) sobre la Superficie: claro en temas oscuros, oscuro en temas claros, siempre legible ahí.
_Avoid_: muted (nombre de variable)

**Tinta tenue**:
El color del texto más suave (categorías, pies, estados): el último en perder legibilidad, nunca el primero.
_Avoid_: dim (nombre de variable), gris

**Acento**:
El color de realce del Tema: rellenos de botón, bordes, píldoras activas. Es un color de superficie, no necesariamente de texto.
_Avoid_: color primario, color de marca (la marca es del Local, no del Tema)

**Tinta de acento**:
La versión del Acento oscurecida (o aclarada) para funcionar **como texto**: sobre superficies claras lee la oscurecida; sobre fondos oscuros lee el Acento aclarado. Nunca una tinta oscura como texto sobre una superficie oscura: eso es camuflaje, no contraste.
_Avoid_: gold-ink (nombre de variable)

## Pedidos, slots y comandas

**Pedido**:
La solicitud de un Comensal registrada con su total autoritativo. El total lo calcula el servidor; lo que el Local cobra es lo que el Pedido registró.
_Avoid_: orden, checkout, transacción

**Estado de pedido**:
La posición del Pedido en su máquina de avance: `pending → confirmed → preparing → ready → on_the_way → delivered`, con `delayed` como desvío dentro de preparación y `cancelled`/`delivered` como terminales sin salida. Nunca retrocede ni salta en silencio.
_Avoid_: status, etapa suelta

**Slot**:
El instante de retiro elegido por el Comensal, alineado a la grilla de anticipación del Local y dentro de su horario real. Un Slot es un instante, no un rango.
_Avoid_: turno, horario de retiro, franja (rango)

**Anticipación**:
Los minutos entre el Despertar y el Slot. La fija el dueño o se deriva de evidencia real de preparación del Local; sin evidencia ni valor explícito, no hay Slot ofrecido.
_Avoid_: lead, colchón

**Despertar**:
El instante en que una comanda programada entra a la cocina: Slot menos Anticipación. Antes del Despertar la comanda existe pero no es trabajo de cocina.
_Avoid_: wakeAt (nombre de variable), activación

**Comanda**:
La cara operativa del Pedido en cocina: lo que se prepara, en qué estación y con qué antigüedad. La comanda despierta; el Pedido se toma.
_Avoid_: ticket (el ticket es la impresión), orden de cocina

**Turno**:
La sesión de trabajo de una persona del equipo (mozo o cocina) en un Local. No confundir con Slot: el Turno es de quien atiende, el Slot es del Comensal que retira.
_Avoid_: shift, jornada (la jornada es el día operativo del cierre)

**Claim**:
La apropiación atómica de un recurso escaso —un Slot, una franja de Reserva, un Cupón de recupero— con exactamente un ganador. El perdedor recibe un rechazo honesto, nunca un duplicado silencioso.
_Avoid_: reserva de recurso, lock (en dominio), apartado

**Reserva**:
La mesa que un Comensal pide para una fecha y hora, con su propia máquina: `requested → confirmed → seated | no_show | cancelled`. Una Reserva cancelada o cumplida libera su lugar.
_Avoid_: booking, reservación

## Lealtad y recupero

**Cliente del Club**:
El Comensal identificado por su teléfono, que acumula puntos y sellos por sus visitas. Sin teléfono no hay identidad de Club, aunque haya Pedido.
_Avoid_: usuario, cuenta, cliente genérico

**Cupón de recupero**:
El código de un solo uso emitido a un Cliente del Club en riesgo de no volver. Sus estados son: vigente, usado, vencido y revocado; revocado gana siempre sobre cualquier otro estado.
_Avoid_: voucher, cupón (a secas: el Catálogo de cupones del dueño es otra cosa, pública y sin dueño de teléfono)

**Catálogo de cupones**:
Los descuentos públicos que el dueño define en su carta. No tienen teléfono dueño ni estado de recupero; se consultan antes que cualquier Cupón de recupero.
_Avoid_: cupones de recupero, promos del Club

## Territorio de datos

**Espejo**:
La copia local de los datos de una réplica: respaldo operativo y efímero, nunca la verdad cuando la nube ya decidió. No es una caché: la caché expira por tiempo, el Espejo se reconcilia por identidad y versión.
_Avoid_: caché, base local, JSON

**Local**:
El restaurante presentable al Comensal, con su carta, sus sucursales y su suscripción. Un Dueño opera un Local; el aislamiento técnico entre locales no se nombra en dominio.
_Avoid_: tenant, cuenta, negocio (genérico)
