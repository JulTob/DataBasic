import { localAccessAvailable } from '../io/local-access.js';
import { VBA_RUN_INSTRUCTION } from '../io/access.js';
import {
    changeDocument,
    setAlternateKey,
    removeAlternateKey,
    formatDataType,
    getConceptualProjection,
    participationName,
    isIdentifyingLink,
    conceptualStatus,
    addAssumption,
    updateAssumption,
    removeAssumption,
    documentAssumptions,
    elementLabel,
    ASSUMPTION_KINDS,
    ASSUMPTION_TEXT_LIMIT,
    addConceptualAttribute,
    updateConceptualAttribute,
    addConceptualRelationship,
    updateConceptualRelationship,
    addConceptualGeneralization,
    updateConceptualGeneralization,
    newId,
    updateColumn,
    validateDocument
    } from '../domain/model.js';
import {
    ACCESS_COMPATIBILITY_HEADING,
    accessStatus
    } from '../domain/access.js';
import {
    deliveryChecklist,
    documentAuthor,
    identityDocumentProblem,
    setDocumentAuthor
    } from '../domain/delivery.js';
import { dataStatus } from '../domain/data.js';
import { typeFields } from './properties.js';
import {
    options,
    check,
    command,
    escapeHTML,
    icon
    } from './html.js';

export function closeDialog() {
    document.querySelector( '#dialog' ).close();
    }

export function openDialog(
        title,
        content,
        onSubmit = null,
        submitLabel = 'Aceptar'
        ) {
    const dialog = document.querySelector( '#dialog' );

    dialog.innerHTML = `<div class="dialog-titlebar"><strong id="dialog-title">${title}</strong>
        <button type="button" data-action="close-dialog" aria-label="Cerrar">${icon( 'x' )}</button></div>
        <form id="dialog-form"><div class="dialog-content">${content}</div>
        <p id="dialog-error" role="alert" hidden></p>
        <footer class="dialog-footer"><button type="button" data-action="close-dialog">
        ${onSubmit ? 'Cancelar' : 'Cerrar'}</button>
        ${onSubmit ? `<button type="submit" class="primary-button">${submitLabel}</button>` : ''}
        </footer></form>`;

    const form = dialog.querySelector( 'form' );
    const synchronizeFields = () => {
        const family = form.querySelector( '[name="typeFamily"]' )?.value;

        for (const group of dialog.querySelectorAll?.( '[data-type-for]' ) || []) {
            const applicable = group.dataset.typeFor === 'characters'
                ? ['CHAR', 'VARCHAR'].includes( family )
                : ['NUMBER', 'DECIMAL'].includes( family );

            group.hidden = !applicable;

            for (const input of group.querySelectorAll( 'input' )) {
                input.disabled = !applicable;
                }
            }

        const rule = form.querySelector( '[name="translationKind"]' )?.value;

        for (const group of dialog.querySelectorAll?.( '[data-translation-for]' ) || []) {
            group.hidden = group.dataset.translationFor !== rule;

            for (const input of group.querySelectorAll( 'input, select' )) {
                input.disabled = group.hidden;
                }
            }

        const attributeRule = form.querySelector( '[name="attributeTranslation"]' )?.value;
        const context = form.querySelector( '[name="cardinalityContext"]' )?.value;

        for (const group of dialog.querySelectorAll?.( '[data-attribute-translation]' ) || []) {
            group.hidden = attributeRule !== group.dataset.attributeTranslation;

            for (const input of group.querySelectorAll( 'input' )) {
                input.disabled = group.hidden;
                }
            }

        for (const group of dialog.querySelectorAll?.( '[data-cardinality-context]' ) || []) {
            group.hidden = context !== 'attributes';

            for (const input of group.querySelectorAll( 'input' )) {
                input.disabled = group.hidden;
                }
            }
        };

    form.onchange = synchronizeFields;
    synchronizeFields();
    form.onsubmit = event => {
        event.preventDefault();

        try {
            onSubmit?.( new FormData( event.currentTarget ) );
            dialog.close();
            }
        catch (error) {
            const message = dialog.querySelector( '#dialog-error' );

            message.textContent = error.message;
            message.hidden = false;
            }
        };

    if (!dialog.open) {
        dialog.showModal();
        }

    globalThis.lucide?.createIcons();
    }

export function showDisplayOptions(
        state,
        commit
        ) {
    const display = state.model.display;
    const toggle = (label, key) => check(
            label,
            key,
            display[key],
            `name="${key}"`
            );

    openDialog(
            'Opciones del documento de base de datos',
            `<div class="dialog-tabs" role="tablist" aria-label="Opciones del documento">
            <button type="button" role="tab" aria-selected="true" data-modal-tab="general">General</button>
            <button type="button" role="tab" aria-selected="false" data-modal-tab="tables">Tablas</button>
            <button type="button" role="tab" aria-selected="false" data-modal-tab="relations">Relaciones</button></div>
            <section data-modal-panel="general"><fieldset><legend>Nombres que se muestran</legend>
            <label class="check"><input type="radio" name="names" value="physical"
                ${display.conceptual ? '' : 'checked'}>Nombres físicos</label>
            <label class="check"><input type="radio" name="names" value="conceptual"
                ${display.conceptual ? 'checked' : ''}>Nombres conceptuales</label></fieldset>
            <fieldset><legend>Dibujo</legend>${toggle( 'Mostrar cuadrícula', 'grid' )}</fieldset></section>
            <section data-modal-panel="tables" hidden><fieldset><legend>Mostrar</legend>
            ${toggle( 'Tipos de datos', 'types' )}${toggle( 'Claves primarias y ajenas (PK/FK)', 'keys' )}
            ${toggle( 'Marcar columnas requeridas con *', 'required' )}</fieldset></section>
            <section data-modal-panel="relations" hidden><fieldset><legend>Mostrar</legend>
            <label>Notación<select name="notation">${options(
                    [['idef1x', 'IDEF1X'], ['crows-foot', 'Patas de cuervo'], ['relational', 'Flecha relacional']],
                    display.notation
                    )}</select></label>${toggle( 'Cardinalidad numérica', 'cardinality' )}
            ${toggle( 'Texto directo de la relación', 'relationshipNames' )}</fieldset></section>`,
            values => commit(
                    changeDocument(
                            state.model,
                            next => {
                                for (const key of [
                                    'types', 'keys', 'required', 'conceptual',
                                    'crowsFeet', 'cardinality', 'relationshipNames', 'grid'
                                    ]) {
                                    next.display[key] = key === 'conceptual'
                                        ? values.get( 'names' ) === 'conceptual'
                                        : values.has( key );
                                    }
                                next.display.notation = values.get( 'notation' );
                                next.display.crowsFeet = next.display.notation === 'crows-foot';
                                }
                            )
                    )
            );
    }

export function showColumnDialog(
        state,
        commit
        ) {
    const table = state.model.tables.find( item => item.id === state.selectedId );
    const field = table?.columns.find( item => item.id === state.selectedColumnId );

    if (!field) {
        return;
        }

    openDialog(
            'Propiedades de columna',
            `<div class="dialog-fields">
            <label>Nombre físico<input name="name" value="${escapeHTML( field.name )}" required maxlength="160"></label>
            ${typeFields( field.type, state.model.profile )}
            ${check( 'Clave primaria (PK)', 'primary', field.primary, `name="primary" ${table.kind === 'view' ? 'disabled' : ''}` )}
            ${check( 'Requerido (NOT NULL)', 'required', field.required, 'name="required"' )}
            <label>Valor predeterminado (expresión SQL)<input name="defaultValue"
                value="${escapeHTML( field.defaultValue )}" maxlength="500" placeholder="Ej.: 0, CURRENT_DATE o 'pendiente'"></label>
            ${domainFields( field.domain )}
            <label>Notas<textarea name="notes" rows="3">${escapeHTML( field.notes )}</textarea></label></div>`,
            values => commit(
                    updateColumn(
                            state.model,
                            table.id,
                            field.id,
                            {
                                name: values.get( 'name' ).trim(),
                                type: dialogDataType( values ),
                                domain: dialogDomain( values ),
                                primary: values.has( 'primary' ),
                                required: values.has( 'required' ),
                                defaultValue: values.get( 'defaultValue' ),
                                notes: values.get( 'notes' )
                                }
                            )
                    )
            );
    }

export function showIndexDialog(
        state,
        commit,
        indexId = null
        ) {
    const table = state.model.tables.find( item => item.id === state.selectedId );

    if (!table) {
        return;
        }

    const index = table.indexes.find( item => item.id === indexId );

    state.editingIndexId = index?.id || null;

    openDialog(
            index ? 'Propiedades del índice' : 'Nuevo índice',
            `<div class="dialog-fields"><label>Nombre<input name="name" required maxlength="160"
                value="${escapeHTML( index?.name || `IX_${table.name}_${table.indexes.length + 1}` )}"></label>
            ${check( 'Índice único', 'unique', index?.unique || false, 'name="unique"' )}
            <fieldset><legend>Columnas del índice</legend>
            ${table.columns.map(
                    field => check(
                            escapeHTML( field.name ),
                            'index-column',
                            index?.columns.includes( field.id ),
                            `name="columns" value="${field.id}"`
                            )
                    ).join( '' )}</fieldset>
            ${index ? command( 'remove-index', 'Eliminar índice', 'trash-2', 'class="danger-button"' ) : ''}</div>`,
            values => commit(
                    changeDocument(
                            state.model,
                            next => {
                                const entity = next.tables.find( item => item.id === table.id );
                                const updated = {
                                    id: index?.id || newId(),
                                    name: values.get( 'name' ).trim(),
                                    unique: values.has( 'unique' ),
                                    columns: values.getAll( 'columns' )
                                    };

                                entity.indexes = entity.indexes.filter( item => item.id !== updated.id );
                                entity.indexes.push( updated );
                                }
                            )
                    )
            );
    }

/** The student who delivers the practice; the DNI letter is checked before saving. */
export function showAuthorDialog(
        state,
        commit
        ) {
    const author = documentAuthor( state.model );
    const field = (name, label, extra = '') => `<label>${label}<input name="${name}" maxlength="120"
            value="${escapeHTML( author[name] )}" ${extra}></label>`;

    openDialog(
            'Datos del alumno',
            `<p>La práctica pide el DNI, el nombre y los apellidos del alumno. Aparecen en la portada
                de la memoria y en el nombre del paquete de entrega.</p>
            <div class="dialog-fields">
                ${field( 'dni', 'DNI o NIE', 'autocomplete="off" placeholder="12345678Z"' )}
                ${field( 'nombre', 'Nombre', 'autocomplete="given-name"' )}
                ${field( 'apellidos', 'Apellidos', 'autocomplete="family-name"' )}
            </div>`,
            values => {
                const dni = values.get( 'dni' );
                const problem = dni.trim() ? identityDocumentProblem( dni ) : null;

                if (problem) {
                    throw new Error( `${problem} Déjalo vacío si prefieres escribirlo después.` );
                    }

                commit( setDocumentAuthor( state.model, {
                    dni,
                    nombre: values.get( 'nombre' ),
                    apellidos: values.get( 'apellidos' )
                    } ) );
                }
            );
    }

/** What the practice asks for, checked on this document, and the package that answers it. */
export function showDeliveryDialog( model ) {
    const checks = deliveryChecklist( model );
    const list = checks.length
        ? `<div class="validation-list">${checks.map(
                item => `<div class="validation-item ${item.level}">
                    ${icon( item.level === 'error' ? 'circle-x' : 'triangle-alert' )}
                    <span>${escapeHTML( item.message )}</span></div>`
                ).join( '' )}</div>`
        : `<div class="validation-success">${icon( 'circle-check' )}
            <strong>El documento cumple lo que DataBasic puede comprobar de la entrega.</strong></div>`;

    openDialog(
            'Paquete de entrega',
            `${list}
            <p>El ZIP de fuentes incluye estos archivos.</p>
            <ul>
                <li><strong>Memoria.docx</strong> con tus datos, diagramas, diseño conceptual,
                    supuestos, semántica perdida y esquema relacional (apartado a).</li>
                <li><strong>Modelo_relacional.vdx</strong> con el dibujo, la leyenda y el
                    diccionario de datos (apartado b).</li>
                <li><strong>Archivos para crear la base de datos</strong> (apartado c).
                    Puedes elegir entre el módulo VBA, el script SQL y el XML con esquema.</li>
                <li><strong>LEEME.txt</strong> con los pasos para crear el archivo .accdb,
                    los diagramas SVG y el proyecto de DataBasic.</li>
            </ul>
            <p>Para obtener el archivo .accdb directamente, usa la edición local con Java y Node.
                El ZIP de tres archivos contiene la memoria Word, el dibujo VDX y la base de datos .accdb.</p>
            <div class="dialog-actions">
                ${localAccessAvailable()
                    ? command( 'download-course-package', 'Word, VDX y ACCDB (.zip)', 'package', 'class="primary-button"' )
                    : ''}
                ${command( 'download-delivery', 'Descargar fuentes (.zip)', 'package' )}
                ${command( 'report-docx', 'Solo la memoria Word', 'file-text' )}
            </div>
            <p>También puedes descargar la memoria en otros formatos para revisar o reutilizar el texto.</p>
            <div class="dialog-actions">
                ${command( 'report-html', 'Memoria HTML', 'file-code' )}
                ${command( 'report-markdown', 'Memoria Markdown', 'scroll-text' )}
            </div>`
            );
    }

export function showValidation( model ) {
    // validateDocument already reports the pending and documentary statuses
    // of a format 2 document; appending conceptualStatus again duplicated them.
    const issues = [...validateDocument( model ), ...dataStatus( model )];

    openDialog(
            'Comprobación del modelo',
            issues.length
                ? `<div class="validation-list">${issues.map(
                        issue => `<div class="validation-item ${issue.level}">
                            ${icon( issue.level === 'error' ? 'circle-x' : 'triangle-alert' )}
                            <span>${escapeHTML( issue.message )}</span>${issue.elementId ? `<button type="button" data-origin="${issue.elementId}">Ver origen</button>` : ''}</div>`
                        ).join( '' )}</div>`
                : `<div class="validation-success">${icon( 'circle-check' )}
                    <strong>El modelo supera las comprobaciones de DataBasic.</strong>
                    <p>Revisa también las reglas de negocio de tu ejercicio:</p>
                    <ul><li>¿Cada entidad representa el concepto adecuado?</li>
                    <li>¿Las claves identifican cada registro?</li>
                    <li>¿La cardinalidad y la opcionalidad reflejan el enunciado?</li></ul></div>`
            );
    }

export function showHelp() {
    openDialog(
            'DataBasic · Guía de práctica',
            `<div class="help-content">
            <p>Trabaja sobre un mismo ejercicio en cuatro vistas. Empieza por el enunciado,
                dibuja el modelo en <strong>Diagrama</strong> y comprueba tus decisiones en
                <strong>Relacional</strong>, <strong>Tablas</strong> y <strong>Consultas</strong>.</p>

            <details><summary>Diagrama · Entidades y relaciones de Chen</summary>
                <p>Arrastra una entidad al lienzo. Con la entidad seleccionada, pulsa
                    <strong>Atributo</strong> y define sus propiedades en el panel inferior.
                    Haz doble clic en un elemento para cambiarle el nombre.</p>
                <p>Pulsa <strong>Relación</strong>, elige dos entidades o añade una tercera y
                    confirma con <strong>Crear relación</strong>. Selecciona el rombo para editar
                    el nombre, los roles y los límites en <strong>Cardinalidad</strong>.</p>
                <p>En una relación binaria, el par (mínimo, máximo) indica cuántas veces
                    puede participar cada ejemplar de esa entidad. Un 1 junto al rombo
                    limita a uno el máximo de la otra rama. N y M indican varios.</p>
                <p>Para una N:N o ternaria, añade los atributos de la relación en
                    <strong>Atributos</strong> y elige la clave de la tabla asociativa en
                    <strong>Correspondencias</strong>. En una ternaria distingue la participación
                    total de cada ejemplar del límite por cada combinación de los otros dos roles.
                    Si el límite depende del período, inclúyelo en el contexto de la decisión.</p>
            </details>

            <details><summary>Diagrama · Atributos multivaluados y especializaciones</summary>
                <p>Selecciona el atributo y pulsa <strong>Multivaluado → Tabla auxiliar</strong>.
                    Si es compuesto, crea antes sus componentes. La clave de la tabla auxiliar reúne
                    la clave de la entidad propietaria y los valores del atributo.</p>
                <p>Selecciona el círculo y pulsa <strong>Tablas de superclase y subclases</strong>.
                    Cada subclase hereda la clave primaria de la superclase y la usa también
                    como clave ajena. Si una clave local es incompatible, abre
                    <strong>Editar atributo y dominio</strong> y desmarca <strong>Clave</strong>
                    para conservar la columna. La exclusión y la cobertura quedan documentadas.</p>
            </details>

            <details><summary>Relacional · Columnas, claves y referencias</summary>
                <p>Haz doble clic en una entidad para editar sus columnas. El perfil del curso
                    ofrece VARCHAR, CHAR, NUMBER y DATE. En <strong>Columnas → Editar</strong>
                    puedes definir el dominio y el valor predeterminado. Cambia el perfil
                    desde <strong>Opciones del modelo</strong>.</p>
                <p>La clave primaria (PK) identifica una fila. Una clave alternativa exige que
                    sus columnas tengan valor. Puedes distinguirla de un índice único en
                    <strong>Índices / Claves alternativas</strong>.</p>
                <p>Pulsa <strong>Relación</strong>. Selecciona primero la tabla referenciada
                    y después la que recibirá la clave ajena (FK). Abre <strong>Varios</strong>
                    para ajustar cardinalidad, dependencia y opcionalidad.</p>
                <p>En los archivos antiguos, la vista Diagrama muestra una reconstrucción parcial.
                    Dos claves ajenas en una tabla no bastan para deducir una relación N:N.</p>
            </details>

            <details><summary>Tablas · Campos, validación y filas de ejemplo</summary>
                <p>La llave señala la clave primaria. En <strong>Campos</strong> puedes ajustar
                    el tipo, tamaño, índice, valor predeterminado y regla de cada campo.</p>
                <p>Por ejemplo, una columna con NOT NULL aparece como <strong>Requerido</strong>.
                    Si ajustas el campo para exportarlo, la columna relacional conserva su definición.
                    <strong>Restablecer lo derivado</strong> recupera los valores del modelo.</p>
                <p><strong>Validación</strong> guarda la descripción, la regla de la tabla y su
                    mensaje de error para la exportación. La <strong>Hoja de datos</strong>
                    comprueba tipos, campos obligatorios, dominios, claves y referencias.
                    Las reglas personalizadas quedan fuera de esa comprobación.</p>
                <p>Escribe filas de ejemplo y sitúa el puntero sobre una celda marcada en rojo
                    para leer el error. Las filas se guardan en el ejercicio y se incluyen en
                    la memoria y en la exportación.</p>
            </details>

            <details><summary>Tablas · Integridad referencial y cascadas</summary>
                <p>Selecciona la línea entre dos tablas y abre <strong>Integridad y búsquedas</strong>.
                    Los símbolos 1 e ∞ indican los extremos de una relación uno a varios.
                    Aquí eliges las acciones en cascada y el campo de búsqueda para la exportación.
                    La hoja de datos de DataBasic no ejecuta las cascadas.</p>
                <p>Supón que ASIGNATURA contiene una clave ajena que apunta a PROFESOR.
                    Si activas la eliminación en cascada, borrar a una profesora elimina también
                    las asignaturas que la referencian. Borrar una asignatura conserva a la profesora.</p>
                <p>La actualización en cascada propaga el cambio de la clave de PROFESOR a
                    las claves ajenas correspondientes de ASIGNATURA.</p>
            </details>

            <details><summary>Consultas · Álgebra relacional y SQL</summary>
                <p>En el ejemplo de la biblioteca, abre <strong>Enunciado</strong> para diseñar el
                    registro de usuarios. <strong>Nuevo reto</strong> utiliza las tablas y filas
                    actuales. Elige la operación en <strong>Familia de retos</strong> o prueba
                    tu propia pregunta en <strong>Consulta libre</strong>.</p>
                <p>DataBasic usa SQLite para las consultas de lectura. Comprueba la sintaxis
                    y los resultados si vas a ejecutar el SQL en otro motor.</p>
            </details>

            <details><summary>Guardar, revisar y entregar el ejercicio</summary>
                <p><strong>Archivo → Guardar</strong> descarga el proyecto de DataBasic.
                    Puedes guardarlo con decisiones pendientes. <strong>Revisar modelo</strong>
                    te indica cuáles debes resolver para generar el SQL completo.</p>
                <p>Usa <strong>Supuestos</strong> para distinguir lo que dice el enunciado,
                    tus decisiones y la semántica perdida. <strong>Base de datos → Modelo →
                    Supuestos</strong> reúne esas anotaciones. <strong>Archivo → Exportar →
                    Memoria Word</strong> las incluye con los diagramas y el esquema relacional.</p>
                <p>En <strong>Archivo → Entrega</strong>, abre <strong>Datos del alumno</strong>
                    para identificar la memoria. <strong>Paquete de entrega</strong> revisa
                    el ejercicio y ofrece las descargas en formato ZIP.</p>
            </details>

            <details><summary>Exportar · Formatos y compatibilidad</summary>
                <p>En <strong>Archivo → Exportar</strong> elige el destino de la base de datos.
                    Puedes descargar un módulo VBA (.bas), un script SQL (.sql) o un XML con
                    esquema (.xml). Revisa los avisos antes de importar. Algunas acciones,
                    como SET NULL, pueden cambiar al exportar.</p>
                <p>La edición local también permite generar el archivo .accdb y preparar
                    el asistente de importación de la plantilla de diagramas.</p>
                <p>El dibujo .vdx conserva tablas agrupadas y conectores. DataBasic no abre
                    ni guarda archivos .vsd. Para obtener un PDF, usa <strong>Imprimir / PDF</strong>.</p>
            </details>

            <details><summary>Mover el dibujo y usar el teclado</summary>
                <p>Arrastra el fondo o usa la rueda para mover el dibujo. Amplía con
                    Ctrl/⌘ + rueda o con el control inferior.</p>
                <p>Ctrl/⌘ + S guarda, Ctrl/⌘ + Z deshace, Ctrl/⌘ + Mayús + Z rehace,
                    Supr elimina y Escape cancela un conector.</p>
            </details>

            <p class="help-sources">DataBasic es un proyecto educativo independiente.
                <a href="./legal.html" target="_blank" rel="noreferrer">Licencias y avisos</a>.</p>
            </div>`
            );
    }


function optionalNumber( value ) {
    return value === '' || value === null ? null : Number( value );
    }

function dialogDataType( values ) {
    const family = values.get( 'typeFamily' );

    if (['NUMBER', 'DECIMAL'].includes( family )
        && values.get( 'typeScale' )
        && !values.get( 'typePrecision' )) {
        throw new Error( 'Indica la precisión antes de elegir una escala.' );
        }

    return formatDataType({
        family,
        length: ['CHAR', 'VARCHAR'].includes( family )
            ? optionalNumber( values.get( 'typeLength' ) )
            : null,
        precision: ['NUMBER', 'DECIMAL'].includes( family )
            ? optionalNumber( values.get( 'typePrecision' ) )
            : null,
        scale: ['NUMBER', 'DECIMAL'].includes( family )
            ? optionalNumber( values.get( 'typeScale' ) )
            : null
        });
    }

function domainFields( domain ) {
    return `<fieldset><legend>Dominio declarativo</legend>
        <div class="parameter-fields">
        <label>Mínimo<input name="domainMinimum" type="number" step="any"
            value="${domain?.minimum ?? ''}"></label>
        <label>Máximo<input name="domainMaximum" type="number" step="any"
            value="${domain?.maximum ?? ''}"></label></div>
        <label>Valores permitidos · uno por línea<textarea name="domainValues" rows="2">${escapeHTML( (domain?.values || []).join( '\n' ) )}</textarea></label>
        <label>Condición adicional<input name="domainCheck"
            value="${escapeHTML( domain?.check || '' )}" placeholder="Condición documentada"></label>
        <p class="field-hint">Se conserva el dominio. La revisión explica qué restricciones
            son documentales y cuáles se traducen al SQL.</p></fieldset>`;
    }

function dialogDomain( values ) {
    const domain = {
        minimum: optionalNumber( values.get( 'domainMinimum' ) ),
        maximum: optionalNumber( values.get( 'domainMaximum' ) ),
        values: String( values.get( 'domainValues' ) || '' ).split( '\n' )
            .map( value => value.trim() ).filter( Boolean ),
        check: String( values.get( 'domainCheck' ) || '' ).trim()
        };

    return domain.minimum === null && domain.maximum === null
        && !domain.values.length && !domain.check ? null : domain;
    }

export function showConceptualAttributeDialog(
        state,
        commit,
        attributeId = null
        ) {
    const semantic = state.model.conceptual;
    const attribute = semantic.attributes.find( item => item.id === attributeId );
    const entities = getConceptualProjection( state.model ).entities;
    const owners = [
        ...entities.map( item => [`entity:${item.id}`, item.name] ),
        ...semantic.relationships.map( item => [`relationship:${item.id}`, `${item.name} · relación`] )
        ];

    if (!owners.length) {
        throw new Error( 'Crea primero una entidad o una relación conceptual.' );
        }

    const selectedOwner = attribute
        ? `${attribute.ownerKind}:${attribute.ownerId}`
        : owners.find( ([value]) => value.endsWith( `:${state.selectedId}` ) )?.[0] || owners[0][0];

    openDialog(
            attribute ? 'Propiedades del atributo' : 'Nuevo atributo conceptual',
            `<div class="dialog-fields">
            <label>Propietario<select name="owner" ${attribute ? 'disabled' : ''}>${options( owners, selectedOwner )}</select></label>
            <label>Nombre<input name="name" required maxlength="160"
                value="${escapeHTML( attribute?.name || 'atributo' )}"></label>
            ${typeFields( attribute?.type || 'NUMBER', state.model.profile )}
            <div class="choice-fields">
            ${check( 'Clave', 'primary', attribute?.primary, 'name="primary"' )}
            ${check( 'Clave parcial', 'partialKey', attribute?.partialKey, 'name="partialKey"' )}
            ${check( 'Requerido', 'required', attribute?.required, 'name="required"' )}
            ${check( 'Multivaluado', 'multivalued', attribute?.multivalued, 'name="multivalued"' )}
            ${check( 'Derivado', 'derived', attribute?.derived, 'name="derived"' )}</div>
            <label>Estructura<select name="structure">${options(
                    [['simple', 'Simple'], ['composite', 'Compuesto']],
                    attribute?.structure || 'simple'
                    )}</select></label>
            <label>Componente de<select name="parentAttributeId">${options(
                    [['', 'Atributo independiente'], ...semantic.attributes
                        .filter( item => item.id !== attributeId && item.structure === 'composite' )
                        .map( item => [item.id, item.name] )],
                    attribute?.parentAttributeId || ''
                    )}</select></label>
            <label>Traducción del atributo<select name="attributeTranslation">${options(
                    [
                        ['', 'Pendiente · conservar sin decidir'],
                        ['flatten', 'Compuesto · descomponer en componentes'],
                        ['omit', 'Derivado · omitir columna'],
                        ['stored', 'Derivado · almacenar valor sin calcularlo'],
                        ['multivalued-table', 'Multivaluado · tabla auxiliar']
                        ],
                    ['flatten', 'omit', 'stored', 'multivalued-table'].includes( attribute?.translation?.kind )
                        ? attribute.translation.kind
                        : ''
                    )}</select></label>
            <label data-attribute-translation="multivalued-table">Tabla auxiliar<input name="attributeTableName"
                value="${escapeHTML( attribute?.translation?.tableName || '' )}"></label>
            <p class="field-hint">Un multivaluado usa la PK propietaria completa más el valor
                o sus componentes simples como PK, con una FK a su propietaria.
                Crea primero los componentes y después elige la tabla auxiliar.</p>
            <label>Regla de derivación<input name="derivation"
                value="${escapeHTML( attribute?.derivation || '' )}"></label>
            <label>Predeterminado · expresión SQL<input name="defaultValue"
                value="${escapeHTML( attribute?.defaultValue || '' )}"></label>
            ${domainFields( attribute?.domain )}
            <label>Notas<textarea name="notes" rows="2">${escapeHTML( attribute?.notes || '' )}</textarea></label>
            <p class="field-hint">Los hechos sin traducción implementada se guardan
                como pendientes o documentales; Revisar modelo muestra su estado.</p></div>`,
            values => {
                const [ownerKind, ownerId] = selectedOwner.split( ':' );
                const chosen = attribute ? [ownerKind, ownerId] : values.get( 'owner' ).split( ':' );
                const definition = {
                    name: values.get( 'name' ).trim(),
                    type: dialogDataType( values ),
                    required: values.has( 'required' ),
                    primary: values.has( 'primary' ),
                    partialKey: values.has( 'partialKey' ),
                    multivalued: values.has( 'multivalued' ),
                    derived: values.has( 'derived' ),
                    structure: values.get( 'structure' ),
                    parentAttributeId: values.get( 'parentAttributeId' ) || null,
                    derivation: values.get( 'derivation' ),
                    defaultValue: values.get( 'defaultValue' ),
                    domain: dialogDomain( values ),
                    notes: values.get( 'notes' )
                    };
                const strategy = values.get( 'attributeTranslation' );

                if (strategy === 'flatten' && definition.structure !== 'composite') {
                    throw new Error( 'Descomponer requiere atributo compuesto.' );
                    }

                if (['omit', 'stored'].includes( strategy ) && !definition.derived) {
                    throw new Error( 'Omitir o almacenar requiere atributo derivado.' );
                    }

                if (strategy === 'multivalued-table' && !definition.multivalued) {
                    throw new Error( 'La tabla auxiliar requiere marcar Multivaluado.' );
                    }

                if (strategy === 'multivalued-table') {
                    definition.translation = {
                        kind: strategy,
                        tableName: String( values.get( 'attributeTableName' ) || '' ).trim()
                        };
                    }
                else if (definition.structure === 'composite'
                    || definition.derived
                    || definition.multivalued) {
                    definition.translation = strategy ? {kind: strategy} : null;
                    }
                else if (strategy) {
                    throw new Error( 'La estrategia elegida requiere atributo compuesto o derivado.' );
                    }

                const next = attribute
                    ? updateConceptualAttribute( state.model, attribute.id, definition )
                    : addConceptualAttribute(
                            state.model,
                            {...definition, ownerKind: chosen[0], ownerId: chosen[1]}
                            );

                state.selectedId = attribute?.id || next.conceptual.attributes.at( -1 ).id;
                state.category = 'definition';
                commit( next );
                }
            );
    }

function initialParticipations( values ) {
    const ids = [values.get( 'entity0' ), values.get( 'entity1' )];

    if (values.has( 'entity2' )) {
        ids.push( values.get( 'entity2' ) );
        }

    return ids.map(
            (entityId, index) => ({
                entityId,
                role: ids.indexOf( entityId ) === ids.lastIndexOf( entityId )
                    ? ''
                    : `rol${index + 1}`,
                ...(ids.length === 3 ? {cardinality: null} : {})
                })
            );
    }

function enableThirdParticipant() {
    const dialog = document.querySelector( '#dialog' );
    const toggle = dialog.querySelector( '[data-third-toggle]' );
    const row = dialog.querySelector( '#third-participant' );
    const select = row.querySelector( 'select' );

    toggle.onclick = () => {
        row.hidden = !row.hidden;
        select.disabled = row.hidden;
        toggle.setAttribute( 'aria-expanded', String( !row.hidden ) );
        toggle.textContent = row.hidden
            ? '+ Añadir tercera entidad'
            : '− Quitar tercera entidad';

        if (!row.hidden) {
            select.focus();
            }
        };
    }

export function showConceptualRelationshipDialog(
        state,
        commit
        ) {
    const entities = getConceptualProjection( state.model ).entities;

    if (!entities.length) {
        throw new Error( 'Crea primero las entidades participantes.' );
        }

    const choices = entities.map( entity => [entity.id, entity.name] );
    const first = entities.find( entity => entity.id === state.selectedId ) || entities[0];
    const others = entities.filter( entity => entity !== first );

    openDialog(
            'Nueva relación conceptual',
            `<div class="dialog-fields relationship-dialog">
            <label>Primera entidad<select name="entity0" autofocus>
                ${options( choices, first.id )}</select></label>
            <label>Segunda entidad<select name="entity1">
                ${options( choices, others[0]?.id || first.id )}</select></label>
            <label id="third-participant" hidden>Tercera entidad<select name="entity2" disabled>
                ${options( choices, others[1]?.id || first.id )}</select></label>
            <button type="button" data-third-toggle aria-expanded="false"
                aria-controls="third-participant">+ Añadir tercera entidad</button></div>`,
            values => {
                const next = addConceptualRelationship(
                        state.model,
                        {participations: initialParticipations( values )}
                        );

                state.selectedId = next.conceptual.relationships.at( -1 ).id;
                state.category = 'misc';
                state.propertiesShown = true;
                commit( next );
                },
            'Crear relación'
            );

    enableThirdParticipant();
    }

export function showMaterializationDialog(
        state,
        commit
        ) {
    const attribute = state.model.conceptual.attributes.find(
            item => item.id === state.selectedId
            );
    const generalization = state.model.conceptual.generalizations.find(
            item => item.id === state.selectedId
            );

    if (attribute) {
        showMultivaluedMaterializationDialog( state, commit, attribute );
        return;
        }

    if (generalization) {
        showClassTablesMaterializationDialog( state, commit, generalization );
        return;
        }

    const relation = state.model.conceptual.relationships.find(
            item => item.id === state.selectedId
            );

    if (!relation) {
        throw new Error( 'Selecciona una relación, un atributo multivaluado o una especialización.' );
        }

    const attributes = state.model.conceptual.attributes.filter(
            item => item.ownerKind === 'relationship' && item.ownerId === relation.id
            );
    const key = relation.translation?.key;
    const identifying = isIdentifyingLink( state.model, relation.id );
    const child = relation.participations.find(
            part => state.model.conceptual.entities.some(
                    entity => entity.id === part.entityId && entity.weak
                    )
            ) || relation.participations.find( part => part.max === 1 );
    const contextIds = relation.translation?.cardinalityContextAttributeIds;
    const context = Array.isArray( contextIds )
        ? contextIds.length ? 'attributes' : 'global'
        : '';

    openDialog(
            'Clave y materialización de la relación',
            `<div class="dialog-fields">
            <label>Regla de transformación<select name="translationKind">${options(
                    [
                        ['association', 'Tabla asociativa · N:N / ternaria'],
                        ...(relation.participations.length === 2
                            ? [['foreign-key', 'FK binaria · elegir lado receptor']]
                            : [])
                        ],
                    relation.translation?.kind || (identifying ? 'foreign-key' : 'association')
                    )}</select></label>
            ${relation.participations.length === 2 ? `<div data-translation-for="foreign-key"><label>Participación receptora de la FK<select name="childParticipationId">${options(
                    relation.participations.map(
                            part => [part.id, participationName( state.model, part )]
                            ),
                    relation.translation?.childParticipationId
                        || (identifying && child?.id) || relation.participations[0].id
                    )}</select></label>
                ${check(
                        'Identificadora · incorpora la FK a la clave primaria de la tabla que referencia',
                        'identifying',
                        identifying,
                        'name="identifying"'
                        )}</div>` : ''}
            <div data-translation-for="association"><label>Tabla asociativa<input name="tableName" required
                value="${escapeHTML( relation.translation?.tableName || relation.name )}"></label>
            <fieldset><legend>Identidad de cada ocurrencia · elección explícita</legend>
            ${relation.participations.map(
                    part => check(
                            escapeHTML( `Clave de ${participationName( state.model, part )}` ),
                            'participationKey',
                            key?.participationIds.includes( part.id ) || false,
                            `name="participationIds" value="${part.id}"`
                            )
                    ).join( '' )}
            ${attributes.map(
                    attribute => check(
                            escapeHTML( attribute.name ),
                            'attributeKey',
                            key?.attributeIds.includes( attribute.id ) || false,
                            `name="attributeIds" value="${attribute.id}"`
                            )
                    ).join( '' )}</fieldset>
            ${relation.participations.length === 3 ? `<fieldset>
                <legend>Contexto de cardinalidad por combinación de los otros roles</legend>
                <label>Ámbito explícito<select name="cardinalityContext">${options(
                        [
                            ['', 'Sin decidir · desconocido documental si es anterior'],
                            ['global', 'Global · sin contexto adicional'],
                            ['attributes', 'Por período u otros atributos de contexto']
                            ],
                        context
                        )}</select></label>
                <div data-cardinality-context>${attributes.filter(
                        attribute => attribute.structure === 'simple'
                            && !attribute.multivalued
                            && !attribute.derived
                            && attribute.required
                        ).map(
                        attribute => check(
                                escapeHTML( attribute.name ),
                                'contextAttribute',
                                contextIds?.includes( attribute.id ) || false,
                                `name="contextAttributeIds" value="${attribute.id}"`
                                )
                        ).join( '' ) || '<p>No hay atributos de contexto simples y requeridos.</p>'}</div>
                <p class="field-hint">Cada rama «Uno» limita su valor por la combinación de
                    los otros roles y este contexto. Elegir período en la identidad no elige
                    el contexto. «Cardinalidad» se configura por separado.</p></fieldset>` : ''}</div>
            <p>¿Puede repetirse la misma combinación en otro período?
                Añade primero ese atributo y selecciónalo si distingue la ocurrencia.</p>
            <p class="field-hint">No se supone que todas las claves participantes basten.
                La materialización y sus referencias se guardan en una sola operación.</p></div>`,
            values => commit(
                    updateConceptualRelationship(
                            state.model,
                            relation.id,
                            {translation: values.get( 'translationKind' ) === 'foreign-key'
                                ? {
                                    kind: 'foreign-key',
                                    childParticipationId: values.get( 'childParticipationId' ),
                                    identifying: values.has( 'identifying' )
                                    }
                                : {
                                kind: 'association',
                                tableName: values.get( 'tableName' ).trim(),
                                ...(relation.participations.length === 3
                                    ? {cardinalityContextAttributeIds: dialogCardinalityContext( values )}
                                    : {}),
                                key: {
                                    participationIds: values.getAll( 'participationIds' ),
                                    attributeIds: values.getAll( 'attributeIds' )
                                    }
                                }}
                            )
                    ),
            'Materializar'
            );
    }

function dialogCardinalityContext( values ) {
    const context = values.get( 'cardinalityContext' );

    if (context === 'global') {
        return [];
        }

    if (context === 'attributes') {
        const attributes = values.getAll( 'contextAttributeIds' );

        if (!attributes.length) {
            throw new Error( 'Selecciona al menos un atributo de contexto o elige Global.' );
            }

        return attributes;
        }

    return null;
    }

function showMultivaluedMaterializationDialog(
        state,
        commit,
        attribute
        ) {
    if (!attribute.multivalued) {
        throw new Error( 'Marca Multivaluado en Editar atributo antes de elegir la tabla auxiliar.' );
        }

    openDialog(
            'Multivaluado → Tabla auxiliar',
            `<div class="dialog-fields"><p><strong>${escapeHTML( attribute.name )}</strong></p>
            <label>Tabla auxiliar<input name="tableName" required
                value="${escapeHTML( attribute.translation?.tableName || attribute.name )}"></label>
            <p>PK: clave propietaria completa + valor o componentes simples.
                FK: clave propietaria completa → tabla propietaria.</p>
            <p class="field-hint">El atributo conceptual y sus componentes se conservan.
                Se retira la copia escalar; las referencias incompatibles se rechazan
                antes de modificar el documento.</p></div>`,
            values => commit(
                    updateConceptualAttribute(
                            state.model,
                            attribute.id,
                            {
                                translation: {
                                    kind: 'multivalued-table',
                                    tableName: values.get( 'tableName' ).trim()
                                    }
                                }
                            )
                    ),
            'Materializar'
            );
    }

function showClassTablesMaterializationDialog(
        state,
        commit,
        generalization
        ) {
    const entities = getConceptualProjection( state.model ).entities;
    const parent = entities.find( item => item.id === generalization.supertypeId );
    const subtypes = generalization.subtypeIds.map(
            id => entities.find( item => item.id === id ).name
            );

    openDialog(
            'Tablas de superclase y subclases',
            `<div class="dialog-fields"><p>Superclase: <strong>${escapeHTML( parent.name )}</strong>.
                Subclases: ${subtypes.map( escapeHTML ).join( ', ' )}.</p>
            <p>La PK completa de la superclase será PK y FK de cada subclase.</p>
            <p class="field-hint">Si una subclase tiene una PK local incompatible, cancela
                y selecciona su atributo → Editar atributo y dominio: desmarca Clave.
                Si su nombre coincide con una columna heredada, renómbralo también.
                Se conserva la columna con su identidad.</p>
            <p>Disjunta/solapada y total/parcial se conservan como restricciones documentales;
                las PK y FK no imponen esas reglas. Las otras estrategias no están implementadas.</p></div>`,
            () => commit(
                    updateConceptualGeneralization(
                            state.model,
                            generalization.id,
                            {translation: {kind: 'class-tables'}}
                            )
                    ),
            'Materializar'
            );
    }

export function showGeneralizationDialog(
        state,
        commit,
        id = null
        ) {
    const projection = getConceptualProjection( state.model );
    const existing = state.model.conceptual.generalizations.find( item => item.id === id );

    if (projection.entities.length < 2) {
        throw new Error( 'Una especialización necesita superclase y al menos una subclase.' );
        }

    openDialog(
            'Generalización / Especialización',
            `<div class="dialog-fields">
            <label>Superclase<select name="supertypeId">${options(
                    projection.entities.map( entity => [entity.id, entity.name] ),
                    existing?.supertypeId || projection.entities[0].id
                    )}</select></label>
            <fieldset><legend>Subclases</legend>${projection.entities.map(
                    entity => check(
                            escapeHTML( entity.name ),
                            'subtypeIds',
                            existing?.subtypeIds.includes( entity.id ) || false,
                            `name="subtypeIds" value="${entity.id}"`
                            )
                    ).join( '' )}</fieldset>
            ${check( 'Disjunta · una sola subclase', 'disjoint', existing?.disjoint ?? true, 'name="disjoint"' )}
            ${check( 'Total · toda ocurrencia pertenece a alguna subclase', 'total', existing?.total || false, 'name="total"' )}
            <label>Notas<textarea name="notes" rows="2">${escapeHTML( existing?.notes || '' )}</textarea></label>
            <p class="field-hint">Se conserva la jerarquía conceptual. Su estado documental
                o pendiente aparece en Revisar modelo.</p></div>`,
            values => {
                const definition = {
                    supertypeId: values.get( 'supertypeId' ),
                    subtypeIds: values.getAll( 'subtypeIds' ),
                    disjoint: values.has( 'disjoint' ),
                    total: values.has( 'total' ),
                    notes: values.get( 'notes' ),
                    translation: existing?.translation || null
                    };
                const next = existing
                    ? updateConceptualGeneralization( state.model, existing.id, definition )
                    : addConceptualGeneralization( state.model, definition );

                state.selectedId = existing?.id || next.conceptual.generalizations.at( -1 ).id;
                state.category = 'definition';
                commit( next );
                }
            );
    }


export function showAlternateKeyDialog(
        state,
        commit,
        keyId = null
        ) {
    const table = state.model.tables.find( item => item.id === state.selectedId );

    if (!table) {
        throw new Error( 'Selecciona una tabla relacional.' );
        }

    const key = (table.alternateKeys || []).find( item => item.id === keyId );

    openDialog(
            key ? 'Editar clave alternativa' : 'Nueva clave alternativa',
            `<div class="dialog-fields">
            <label>Nombre<input name="name" required
                value="${escapeHTML( key?.name || `AK_${table.name}` )}"></label>
            <fieldset><legend>Columnas de la clave candidata</legend>
            ${table.columns.map(
                    field => check(
                            escapeHTML( field.name ),
                            'key-column',
                            key?.columns.includes( field.id ) || false,
                            `name="columns" value="${field.id}"`
                            )
                    ).join( '' )}</fieldset>
            ${key ? check( 'Eliminar esta clave alternativa', 'remove', false, 'name="remove"' ) : ''}
            <p class="field-hint">La clave identifica cada fila y sus columnas pasan a ser
                requeridas. Un índice único de rendimiento se edita por separado.</p></div>`,
            values => commit(
                    key && values.has( 'remove' )
                        ? removeAlternateKey( state.model, table.id, key.id )
                        : setAlternateKey(
                                state.model,
                                table.id,
                                {
                                    ...(key ? {id: key.id} : {}),
                                    name: values.get( 'name' ).trim(),
                                    columns: values.getAll( 'columns' )
                                    }
                                )
                    )
            );
    }

/** Elements an assumption can refer to, with their readable labels. */
function assumptionTargets( model ) {
    const projection = getConceptualProjection( model );
    const ids = [
        ...projection.entities.map( item => item.id ),
        ...projection.relationships.map( item => item.id ),
        ...projection.generalizations.map( item => item.id ),
        ...projection.attributes.map( item => item.id )
        ];

    return ids
        .map( id => [id, elementLabel( model, id )] )
        .filter( ([, label]) => label );
    }

export function showAssumptionDialog(
        state,
        commit,
        assumptionId = null
        ) {
    const existing = documentAssumptions( state.model ).find( item => item.id === assumptionId );
    const targets = assumptionTargets( state.model );
    const preselected = existing
        ? existing.elementId || ''
        : targets.some( ([id]) => id === state.selectedId ) ? state.selectedId : '';

    openDialog(
            existing ? 'Editar supuesto' : 'Nuevo supuesto',
            `<div class="dialog-fields">
            <label>Clase<select name="kind">${options( ASSUMPTION_KINDS, existing?.kind || 'supuesto' )}</select></label>
            <label>Texto<textarea name="text" rows="4" required
                maxlength="${ASSUMPTION_TEXT_LIMIT}">${escapeHTML( existing?.text || '' )}</textarea></label>
            <label>Se refiere a<select name="elementId">${options(
                    [['', 'Todo el diseño'], ...targets],
                    preselected
                    )}</select></label>
            ${existing ? check( 'Eliminar este supuesto', 'remove', false, 'name="remove"' ) : ''}
            <p class="field-hint">Semántica del enunciado: lo que afirma el texto de la práctica.
                Supuesto semántico: lo que decides porque el enunciado no lo dice.
                Semántica perdida: lo que el modelo relacional no impone y conviene explicar.</p></div>`,
            values => {
                const definition = {
                    kind: values.get( 'kind' ),
                    text: values.get( 'text' ),
                    elementId: values.get( 'elementId' ) || null
                    };
                const next = existing && values.has( 'remove' )
                    ? removeAssumption( state.model, existing.id )
                    : existing
                        ? updateAssumption( state.model, existing.id, definition )
                        : addAssumption( state.model, definition );

                state.category = 'assumptions';
                commit( next );
                }
            );
    }

/** Available export formats and compatibility warnings for this model. */
export function showAccessDialog( model ) {
    const issues = accessStatus( model );
    const routes = [
        {
            action: 'download-access-vba',
            label: 'Módulo VBA con DAO (.bas)',
            text: 'Crea las tablas, las claves, las relaciones y las consultas con sus datos de ejemplo. '
                + 'Incluye reglas de validación, valores predeterminados, índices, cascadas y búsquedas. '
                + 'En una base en blanco, pulsa Alt+F11 y elige Archivo → Importar archivo. '
                + VBA_RUN_INSTRUCTION
            },
        {
            action: 'download-access-sql',
            label: 'Script SQL (.sql)',
            text: 'Ejecuta una instrucción por consulta para crear tablas, claves, índices y relaciones. '
                + 'El archivo enumera al final las reglas, los valores predeterminados y las búsquedas '
                + 'que debes configurar después.'
            },
        {
            action: 'download-access-xml',
            label: 'XML con esquema (.xml)',
            text: 'Importa el archivo en Datos externos → Archivo XML para crear las tablas con '
                + 'sus claves, tipos e índices. Después, crea las relaciones en '
                + 'Herramientas de base de datos → Relaciones.'
            }
        ];

    openDialog(
            'Exportar a Access',
            `<div class="access-routes">
                <section class="access-route"><h3>Base de datos (.accdb)</h3>
                    ${localAccessAvailable()
                        ? command( 'download-accdb', 'Descargar base de datos', 'download' )
                        : '<p>Abre la edición local con npm start y Java 17 o posterior para generar el archivo en tu equipo.</p>'}
                </section>
                ${routes.map(
                        route => `<section class="access-route"><h3>${escapeHTML( route.label )}</h3>
                            <p>${escapeHTML( route.text )}</p>
                            ${command( route.action, 'Descargar', 'download' )}</section>`
                        ).join( '' )}
                ${issues.length
                    ? `<h3>${ACCESS_COMPATIBILITY_HEADING}</h3>
                        <ul>${issues.map( item => `<li>${escapeHTML( item.message )}</li>` ).join( '' )}</ul>`
                    : ''}</div>`
            );
    }

export function showAssumptionsOverview( model ) {
    const groups = ASSUMPTION_KINDS.map(
            ([kind, label]) => ({
                label,
                items: documentAssumptions( model ).filter( item => item.kind === kind )
                })
            );
    const documentary = conceptualStatus( model ).filter( item => item.code === 'documentary' );
    const target = item => (item.elementId && elementLabel( model, item.elementId )) || 'Todo el diseño';

    openDialog(
            'Supuestos del diseño',
            `<div class="assumptions-overview">${groups.map(
                    group => `<h3>${escapeHTML( group.label )}</h3>
                        <div class="conceptual-list">${group.items.map(
                                item => `<button type="button" data-action="edit-assumption"
                                    data-assumption-id="${item.id}">
                                    <strong>${escapeHTML( target( item ) )}</strong>
                                    <span>${escapeHTML( item.text )}</span></button>`
                                ).join( '' ) || '<p>Sin entradas.</p>'}</div>`
                    ).join( '' )}
                <h3>Semántica perdida que detecta DataBasic</h3>
                ${documentary.length
                    ? `<ul>${documentary.map( item => `<li>${escapeHTML( item.message )}</li>` ).join( '' )}</ul>`
                    : '<p>Ninguna restricción documental por ahora.</p>'}
                ${command( 'assumption', 'Añadir supuesto…', 'message-square-text' )}
                <p class="field-hint">Archivo → Exportar → Memoria Word reúne estas entradas con los
                    diagramas, las tablas de atributos y relaciones y el esquema relacional.</p></div>`
            );
    }
