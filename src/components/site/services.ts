// Registro único de servicios de CreAPP. Fuente de la taxonomía: alimenta la
// navbar con dropdowns, las rutas de react-router y la plantilla ServicePage.
// TS puro (sin JSX): testeable con node:test. El copy (eyebrow/lead/
// deliverables/includes) se completa en la Task 2, grounded en el PDF
// institucional + client_profile.json. graphicKey mapea a un componente en la
// capa de vista (ServicePage), no se importa acá.

export type ServiceGroup = 'desarrollo' | 'seguridad' | 'marketing';

export interface Service {
    group: ServiceGroup;
    slug: string;
    title: string;
    eyebrow: string;
    lead: string;
    /** Titular de la sección "Qué incluye" — único por servicio, no plantillado. */
    includesTitle: string;
    /** Titular de la sección "Qué te llevás" — único por servicio. */
    deliverablesTitle: string;
    /** Titular de la franja de cierre (CTA) — único por servicio. */
    ctaTitle: string;
    /** Palabra/frase de `ctaTitle` resaltada en acento (substring exacto de ctaTitle). */
    ctaAccent: string;
    deliverables: string[];
    includes: { t: string; d: string }[];
    graphicKey: string;
    interactive: boolean;
    illustrative?: boolean;
}

export const GROUP_LABELS: Record<ServiceGroup, string> = {
    desarrollo: 'Desarrollo',
    seguridad: 'Seguridad',
    marketing: 'Marketing & Contenidos',
};

// Orden del menú = orden de este array. Copy grounded en el PDF institucional
// aprobado (vía AREAS de content.ts) + client_profile.json. Sin proveedores LLM
// ni precios. Seguridad redactada en capacidad.
export const SERVICES: Service[] = [
    {
        group: 'desarrollo', slug: 'software', title: 'Software', graphicKey: 'software', interactive: false,
        eyebrow: 'Apps, plataformas y sistemas a medida',
        lead: 'Convertimos un proceso manual en un producto propio. Apps, plataformas y sistemas a medida, construidos para escalar y pensados para tus usuarios — no un Excel estirado hasta que se rompe.',
        includesTitle: 'Software hecho para durar, no para la demo.',
        deliverablesTitle: 'Te queda un producto propio, no una dependencia.',
        ctaTitle: 'Convirtamos tu proceso en producto.', ctaAccent: 'producto',
        deliverables: ['Código propio y documentado', 'Deploy & CI/CD', 'Documentación técnica', 'Soporte post-lanzamiento'],
        includes: [
            { t: 'Apps nativas iOS / Android', d: 'Producto móvil de calidad, con la experiencia que tus usuarios esperan en cada plataforma.' },
            { t: 'Plataformas web escalables', d: 'React + TypeScript y arquitectura que aguanta el crecimiento, no solo la demo.' },
            { t: 'Software a medida', d: 'Tu operación en un sistema propio, diseñado alrededor de cómo trabajás realmente.' },
            { t: 'Automatización de procesos', d: 'Integramos lo que hoy no se habla y automatizamos las tareas repetitivas.' },
        ],
    },
    {
        group: 'desarrollo', slug: 'ia', title: 'IA & Machine Learning', graphicKey: 'ia', interactive: true,
        eyebrow: 'IA donde suma, no humo',
        lead: 'Inteligencia artificial donde suma de verdad, no humo. Agentes, automatización y modelos integrados a tu operación desde el día uno, con una postura honesta sobre qué hace y qué no.',
        includesTitle: 'IA que trabaja, no que impresiona.',
        deliverablesTitle: 'Resuelve tu trabajo — y lo podés medir.',
        ctaTitle: 'Metamos IA en tu operación.', ctaAccent: 'IA',
        deliverables: ['IA integrada a tu producto', 'Flujos versionados', 'Evaluación honesta de alcance', 'Monitoreo de resultados'],
        includes: [
            { t: 'Agentes IA & chatbots', d: 'Atención y tareas automatizadas que responden en tu tono.' },
            { t: 'Automatización inteligente', d: 'Documentos, respuestas y flujos de trabajo que se resuelven solos.' },
            { t: 'Modelos predictivos', d: 'Decisiones basadas en los datos de tu negocio, no en intuición.' },
            { t: 'Procesamiento de lenguaje', d: 'Entender y generar texto a escala: clasificación, extracción y generación.' },
        ],
    },
    {
        group: 'seguridad', slug: 'pentesting', title: 'Pentesting', graphicKey: 'scan', interactive: true, illustrative: true,
        eyebrow: 'Encontrar las puertas abiertas antes que otro',
        lead: 'Evaluamos tus sistemas, aplicaciones e infraestructura para encontrar y priorizar los puntos débiles antes de que los encuentre un atacante. Un informe claro, ordenado por severidad, con un plan concreto de qué resolver primero.',
        includesTitle: 'Te atacamos nosotros, antes que ellos.',
        deliverablesTitle: 'Salís sabiendo qué cerrar primero.',
        ctaTitle: 'Probemos tus defensas.', ctaAccent: 'defensas',
        deliverables: ['Informe priorizado por severidad', 'Prueba de concepto de cada hallazgo', 'Plan de remediación', 'Re-test de verificación'],
        includes: [
            { t: 'Análisis de vulnerabilidades', d: 'Identificamos y priorizamos los puntos débiles de tus sistemas, apps e infraestructura.' },
            { t: 'Pruebas sobre apps web', d: 'Revisamos tu plataforma buscando las fallas que realmente se explotan.' },
            { t: 'Informe accionable', d: 'Qué arreglar, en qué orden y por qué — sin tecnicismos vacíos.' },
            { t: 'Re-test al cerrar', d: 'Verificamos que cada hallazgo quedó efectivamente resuelto.' },
        ],
    },
    {
        group: 'seguridad', slug: 'soc', title: 'Análisis SOC', graphicKey: 'soc', interactive: false, illustrative: true,
        eyebrow: 'Guardia continua, mientras dormís',
        lead: 'Agentes autónomos que hacen guardia sobre tu entorno de forma continua: separan el ruido de lo que importa, correlacionan los eventos sospechosos y contienen los incidentes mientras tu equipo descansa. Vos te enterás con todo resuelto y documentado.',
        includesTitle: 'Alguien siempre está mirando.',
        deliverablesTitle: 'Dormís tranquilo, decidís con datos.',
        ctaTitle: 'Pongamos todo bajo radar.', ctaAccent: 'bajo radar',
        deliverables: ['Guardia continua con agentes autónomos', 'Alertas priorizadas con contexto', 'Contención y registro de cada incidente', 'Resumen de lo ocurrido cada mañana'],
        includes: [
            { t: 'Vigilancia continua', d: 'Agentes que observan la actividad de tu entorno sin pausa, de día y de noche.' },
            { t: 'Correlación de eventos', d: 'Unimos señales sueltas que, juntas, cuentan un ataque.' },
            { t: 'Respuesta ante incidentes', d: 'Contención inmediata de lo que lo requiere, con cada paso registrado.' },
            { t: 'Resumen al despertar', d: 'Qué pasó, qué se hizo y qué queda por revisar, en un resumen legible.' },
        ],
    },
    {
        group: 'seguridad', slug: 'auditorias', title: 'Auditorías', graphicKey: 'audit', interactive: false, illustrative: true,
        eyebrow: 'La foto honesta de tu postura',
        lead: 'Evaluamos la postura de seguridad de tus aplicaciones, tu infraestructura y tus procesos contra buenas prácticas, y además traducimos los reportes de las herramientas que ya usás en un diagnóstico claro con prioridades. Primero entender el riesgo; después, un plan para bajarlo.',
        includesTitle: 'Dónde estás parado, sin maquillaje.',
        deliverablesTitle: 'Salís con un plan, no con un susto.',
        ctaTitle: 'Midamos tu exposición.', ctaAccent: 'exposición',
        deliverables: ['Diagnóstico de postura', 'Hallazgos priorizados por severidad', 'Plan de remediación', 'Re-test de verificación'],
        includes: [
            { t: 'Auditoría de aplicaciones', d: 'Revisión de la seguridad de tu software y sus integraciones.' },
            { t: 'Auditoría de infraestructura', d: 'Configuraciones, accesos y exposición de tus servidores y servicios.' },
            { t: 'Revisión de procesos', d: 'Cómo maneja tu equipo accesos, datos y respuestas a incidentes.' },
            { t: 'Reportes sobre lo que ya tenés', d: 'Tomamos los registros y reportes de las herramientas que ya usás y los convertimos en un informe legible para decidir.' },
            { t: 'Plan de remediación', d: 'Qué arreglar, en qué orden y por qué, con verificación al cerrar.' },
        ],
    },
    {
        group: 'marketing', slug: 'community', title: 'Community Management', graphicKey: 'marketing', interactive: false,
        eyebrow: 'Management agéntico: tu marca publica sola',
        lead: 'La ingeniería también se comunica. Un equipo de agentes de IA planifica, produce, publica y conversa por tu marca, y vos aprobás con un toque. Contenido de calidad de agencia, calendario y publicación, y una interfaz para ver tu campaña desarrollarse en tiempo real, día tras día.',
        includesTitle: 'Un equipo de agentes, siempre en marcha.',
        deliverablesTitle: 'La cuenta que crece mes a mes.',
        ctaTitle: 'Pongamos tu marca a publicar.', ctaAccent: 'publicar',
        deliverables: ['Plan de contenido', 'Piezas listas para publicar', 'Portal en tiempo real', 'Reporte mensual'],
        includes: [
            { t: 'Estrategia de contenido', d: 'Qué decir, a quién y cada cuánto. Un agente estratega lo define; un plan, no publicaciones sueltas.' },
            { t: 'Producción audiovisual', d: 'Reels, carruseles e historias con calidad de agencia, armados por agentes y listos para publicar.' },
            { t: 'Portal en tiempo real', d: 'Una interfaz para ver cómo se desarrolla tu campaña día tras día: qué se publicó, qué sigue y qué falta aprobar.' },
            { t: 'Comunidad', d: 'Respuesta y conversación con tu audiencia, en tu tono. Lo delicado se deriva siempre a una persona.' },
        ],
    },
    {
        group: 'marketing', slug: 'publicidad', title: 'Publicidad & Campañas', graphicKey: 'ads', interactive: false,
        eyebrow: 'Pauta que trae clientes, no likes',
        lead: 'Paid media para que el producto llegue a quien lo necesita: armado, segmentación y optimización de campañas en buscadores y redes. Agentes que ajustan la pauta por rendimiento real y vos aprobando los cambios, medido por resultados y no por vanidad.',
        includesTitle: 'La pauta puesta donde convierte.',
        deliverablesTitle: 'Reportes de plata, no de aplausos.',
        ctaTitle: 'Llevemos tu producto a quien compra.', ctaAccent: 'compra',
        deliverables: ['Plan de campaña', 'Segmentación de audiencias', 'Optimización continua', 'Reporte de resultados'],
        includes: [
            { t: 'Campañas de búsqueda', d: 'Aparecer justo cuando alguien busca lo que ofrecés.' },
            { t: 'Campañas en redes', d: 'Pauta segmentada donde está tu audiencia.' },
            { t: 'Segmentación & optimización', d: 'Agentes que pausan lo que no rinde y mueven presupuesto a lo que sí. Vos aprobás los cambios.' },
            { t: 'Medición', d: 'Reportes claros de qué funcionó y qué no.' },
        ],
    },
];

export function servicePath(s: Pick<Service, 'group' | 'slug'>): string {
    return `/${s.group}/${s.slug}`;
}

export function getService(group: string, slug: string): Service | undefined {
    return SERVICES.find((s) => s.group === group && s.slug === slug);
}

export function servicesByGroup(): Record<ServiceGroup, Service[]> {
    const out: Record<ServiceGroup, Service[]> = { desarrollo: [], seguridad: [], marketing: [] };
    for (const s of SERVICES) out[s.group].push(s);
    return out;
}
