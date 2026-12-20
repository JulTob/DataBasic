import test from 'node:test';
import assert from 'node:assert/strict';
import {
    exampleDocument,
    emptyDocument,
    addAssumption,
    addConceptualEntity,
    addConceptualAttribute,
    addConceptualGeneralization,
    addConceptualRelationship,
    setDiagramMode,
    updateTable,
    updateConceptualAttribute,
    updateConceptualGeneralization,
    updateConceptualRelationship,
    validType
    } from '../src/domain/model.js';
import { renderProperties, typeFields } from '../src/ui/properties.js';
import {
    initialLayout,
    ribbonContents
    } from '../src/ui/layout.js';

function interfaceState() {
    const model = exampleDocument();

    return {
        model,
        selectedId: model.tables[0].id,
        selectedColumnId: model.tables[0].columns[0].id,
        category: 'definition',
        tab: 'database',
        propertiesShown: true,
        tool: 'pointer',
        past: [],
        future: [],
        clipboard: null
        };
    }

test( 'UI-01: la estructura mantiene cinta, formas, lienzo y propiedades inferiores', () => {
    const html = initialLayout( interfaceState() );

    for (const label of [
        'Menús de DataBasic',
        'Formas',
        'Lienzo del modelo de base de datos',
        'aria-label="Propiedades"',
        'Propiedades <span id="properties-name">'
        ]) {
        assert.ok( html.includes( label ) );
        }

    assert.doesNotMatch( html, /Propiedades de la base de datos/ );
    assert.ok( html.indexOf( 'id="canvas"' ) < html.indexOf( 'id="properties-pane"' ) );
    } );

test( 'Chen permite definir un atributo desde el panel inferior', () => {
    const state = interfaceState();
    const model = addConceptualEntity(
            setDiagramMode( emptyDocument(), 'chen' ),
            {name: 'Hotel'}
            );

    state.model = addConceptualAttribute(
            model,
            {
                ownerId: model.conceptual.entities[0].id,
                name: 'nombre',
                type: 'VARCHAR(80)'
                }
            );
    state.selectedId = state.model.conceptual.attributes.at( -1 ).id;

    const html = renderProperties( state.model, state );

    assert.match( html, /<input data-field="name" value="nombre"/ );
    assert.match( html, /data-type-cell>[\s\S]*data-field="type" data-type-select/ );
    assert.match( html, /value="VARCHAR\(80\)"\s+selected/ );
    assert.doesNotMatch( html, /data-col-id/ );
    assert.match( html, /data-field="structure"[^>]*>\s*<option value="simple"\s+selected/ );
    assert.match( html, /data-action="edit-attribute"/ );

    for (const field of ['primary', 'partialKey', 'required', 'multivalued', 'derived']) {
        assert.match( html, new RegExp( `data-field="${field}"\\s*>` ) );
        }

    state.selectedId = state.model.conceptual.attributes[0].id;
    const identifier = renderProperties( state.model, state );

    assert.match( identifier, /data-field="primary" checked/ );
    assert.match( identifier, /data-field="required" checked disabled/ );
    assert.match( identifier, /data-field="partialKey"\s+disabled/ );
    } );

test( 'Los orígenes multivaluado y jerarquía muestran acción y resumen de PK/FK', () => {
    const state = interfaceState();

    state.model = addConceptualEntity( emptyDocument(), {name: 'Persona'} );
    state.model = addConceptualEntity( state.model, {name: 'Socia', withIdentifier: false} );
    const [parent, subtype] = state.model.conceptual.entities;

    state.model = addConceptualAttribute(
            state.model,
            {
                ownerKind: 'entity',
                ownerId: parent.id,
                name: 'telefono',
                type: 'VARCHAR(24)',
                multivalued: true
                }
            );
    state.selectedId = state.model.conceptual.attributes.at( -1 ).id;
    assert.match( renderProperties( state.model, state ), /Multivaluado → Tabla auxiliar/ );
    state.model = updateConceptualAttribute(
            state.model,
            state.selectedId,
            {translation: {kind: 'multivalued-table', tableName: 'Telefonos'}}
            );
    const attribute = renderProperties( state.model, state );

    assert.match( attribute, /data-field="multivalued" checked disabled/ );
    assert.match( attribute, /data-field="structure" disabled/ );
    assert.match( attribute, /Telefonos.*PK:.*telefono/s );
    assert.match( attribute, /FK:.*Telefonos.*Persona/s );
    assert.match( attribute, /Documental:/ );

    state.model = addConceptualGeneralization(
            state.model,
            {supertypeId: parent.id, subtypeIds: [subtype.id]}
            );
    state.selectedId = state.model.conceptual.generalizations[0].id;
    assert.match( renderProperties( state.model, state ), /Tablas de superclase y subclases/ );
    state.model = updateConceptualGeneralization(
            state.model,
            state.selectedId,
            {translation: {kind: 'class-tables'}}
            );
    const classes = renderProperties( state.model, state );

    assert.match( classes, /Socia.*PK:/s );
    assert.match( classes, /FK:.*Socia.*Persona/s );
    assert.match( classes, /restricciones documentales/ );
    } );

test( 'UI-02/UI-03: definición presenta campos y sincronización documentados', () => {
    const state = interfaceState();
    const html = renderProperties( state.model, state );

    for (const name of [
        'Nombre físico:',
        'Nombre conceptual:',
        'Espacio de nombres:',
        'Sincronizar nombres al escribir',
        'Identificador principal',
        'Índices'
        ]) {
        assert.ok( html.includes( name ) );
        }
    } );

test( 'UI-04: columnas presenta PK, requerido y acciones de edición', () => {
    const state = interfaceState();

    state.category = 'columns';

    const html = renderProperties( state.model, state );

    for (const token of [
        'Tipo de datos',
        'data-field="required"',
        'data-field="primary"',
        'data-action="add-column"',
        'data-action="remove-column"',
        'data-action="edit-column"',
        'data-action="column-up"',
        'data-action="column-down"'
        ]) {
        assert.ok( html.includes( token ) );
        }
    } );

test( 'UI-05: Varios separa cardinalidad, tipo y opcionalidad de la relación', () => {
    const state = interfaceState();

    state.selectedId = state.model.relationships[0].id;
    state.category = 'misc';

    const html = renderProperties( state.model, state );

    for (const text of [
        'Cardinalidad',
        'Cero o más',
        'Uno o más',
        'Cero o uno',
        'Exactamente uno',
        'Identificadora',
        'Obligatoriedad de la referencia',
        'Opcional'
        ]) {
        assert.ok( html.includes( text ) );
        }
    } );

test( 'El contenido importado se escapa en las ventanas de propiedades', () => {
    const state = interfaceState();

    state.model = updateTable(
            state.model,
            state.selectedId,
            {name: '\"><img src=x onerror=alert(1)>'}
            );

    const html = renderProperties( state.model, state );

    assert.ok( !html.includes( '<img' ) );
    assert.ok( html.includes( '&lt;img' ) );
    } );

test( 'El portapapeles y la edición sin selección muestran estados deshabilitados', () => {
    const state = interfaceState();

    state.tab = 'home';
    state.selectedId = null;

    const html = ribbonContents( state );

    assert.match( html, /data-action="paste"[^>]*disabled/ );
    assert.match( html, /data-action="copy"[^>]*disabled/ );
    assert.match( html, /data-action="delete"[^>]*disabled/ );
    } );

test( 'Los tipos parametrizados rechazan precisión y tamaños inválidos', () => {
    assert.equal( validType( 'DECIMAL(10,2)' ), true );
    assert.equal( validType( 'DECIMAL(2,10)' ), false );
    assert.equal( validType( 'VARCHAR(0)' ), false );
    assert.equal( validType( 'INTEGER; DROP TABLE x' ), false );
    } );


test( 'Las cuatro vistas comparten documento y ofrecen un selector de tipos', () => {
    const html = initialLayout( interfaceState() );

    assert.match( html, /<select id="view-select" data-view[\s\S]*value="chen"[\s\S]*value="relational"\s+selected[\s\S]*value="tables"/ );
    assert.match( html, /data-mode="queries"/ );
    assert.match( html, /id="profile-select" data-profile/ );
    assert.match( html, /Curso · VARCHAR, CHAR, NUMBER, DATE/ );
    assert.match( html, /Vista SQL/ );
    } );


test( 'Los parámetros del tipo conservan precisión y escala completas', () => {
    const html = typeFields( 'NUMBER(10,2)', 'course' );

    assert.match( html, /name="typePrecision"[^>]*value="10"/ );
    assert.match( html, /name="typeScale"[^>]*value="2"/ );
    assert.match( html, /value="VARCHAR"/ );
    assert.doesNotMatch( html, /value="BOOLEAN"/ );
    } );

test( 'Una N:N pendiente muestra roles y acceso a materialización sin fingir FK', () => {
    const state = interfaceState();

    state.model = addConceptualRelationship(
            setDiagramMode( state.model, 'chen' ),
            {
                name: 'Lectura',
                participations: [
                    {entityId: state.model.tables[0].id, role: 'lector', min: 0, max: null},
                    {entityId: state.model.tables[2].id, role: 'obra', min: 0, max: null}
                    ],
                translation: null
                }
            );
    state.selectedId = state.model.conceptual.relationships.at( -1 ).id;
    state.category = 'misc';

    const roles = renderProperties( state.model, state );

    assert.match( roles, /data-category="misc"[^>]*>Cardinalidad</ );
    assert.doesNotMatch( roles, /Varios|Letra junto al rombo/ );
    assert.match( roles, /Participaciones, roles y límites/ );
    assert.match( roles, /class="relationship-definition".*data-field="name" value="Lectura"/s );
    assert.match( roles, /data-field="identifying"\s*>\s*Vínculo identificador \(rombo doble\)/ );
    assert.match( roles, /value="lector"/ );
    assert.match( roles, /value="N"/ );

    state.category = 'translation';
    const translation = renderProperties( state.model, state );

    assert.match( translation, /Pendiente/ );
    assert.match( translation, /data-action="materialize"/ );
    } );

function assertParticipationOrder(
        html,
        count
        ) {
    const headings = [...html.matchAll( /<th scope="col">([^<]+)</g )];
    const rows = [...html.matchAll( /<tr>\s*<th scope="row">.*?<\/tr>/gs )];

    assert.deepEqual(
            headings.map( match => match[1] ),
            ['Entidad', 'Mínimo', 'Máximo', 'Cardinalidad (junto al rombo)', 'Rol']
            );
    assert.equal( rows.length, count );

    for (const [row] of rows) {
        const fields = [...row.matchAll( /data-field="([^"]+)"/g )];

        assert.deepEqual(
                fields.map( match => match[1] ),
                ['min', 'max', 'cardinalityLabel', 'role']
                );
        }
    }

test( 'Cardinalidad muestra el máximo opuesto y protege las claves materializadas', () => {
    const state = interfaceState();

    state.model = addConceptualRelationship(
            setDiagramMode( state.model, 'chen' ),
            {
                name: 'Lectura',
                participations: [
                    {entityId: state.model.tables[0].id, role: 'lector', min: 0, max: null},
                    {entityId: state.model.tables[1].id, role: 'préstamo', min: 1, max: 1}
                    ],
                translation: null
                }
            );
    state.selectedId = state.model.conceptual.relationships.at( -1 ).id;
    state.category = 'misc';

    const html = renderProperties( state.model, state );

    const symbols = [...html.matchAll( /data-field="cardinalityLabel"\s+value="([^"]*)"/g )];

    assertParticipationOrder( html, 2 );
    assert.deepEqual( symbols.map( match => match[1] ), ['1', 'N'] );
    assert.match( html, /máximo de la otra rama/ );
    assert.doesNotMatch( html, /data-field="cardinality"/ );

    const relation = state.model.conceptual.relationships.at( -1 );

    state.model = updateConceptualRelationship( state.model, relation.id, {
        translation: {
            kind: 'foreign-key',
            childParticipationId: relation.participations[1].id,
            identifying: true
            }
        });
    const materialized = renderProperties( state.model, state );

    assert.match( materialized, /data-field="identifying" checked disabled/ );
    assert.match( materialized, /Consulta Correspondencias/ );
    } );

test( 'Cardinalidad ternaria distingue roles de una misma entidad y admite símbolos pendientes', () => {
    const state = interfaceState();
    const [member, , book] = state.model.tables;

    state.model = addConceptualRelationship( setDiagramMode( state.model, 'chen' ), {
        name: 'Recomienda',
        participations: [
            {entityId: member.id, role: 'emisor', cardinality: null},
            {entityId: book.id, role: 'obra', cardinality: null},
            {entityId: member.id, role: 'receptor', cardinality: null}
            ]
        });
    state.selectedId = state.model.conceptual.relationships.at( -1 ).id;
    state.category = 'misc';
    const html = renderProperties( state.model, state );

    assertParticipationOrder( html, 3 );
    assert.equal( (html.match( /placeholder="Pendiente"/g ) || []).length, 3 );
    assert.match( html, /Cardinalidad por combinación/ );
    assert.match( html, /aria-label="Rol · Socio · 1"/ );
    assert.match( html, /aria-label="Rol · Libro"/ );
    assert.match( html, /aria-label="Rol · Socio · 2"/ );
    assert.doesNotMatch( html, /data-field="identifying"|data-field="cardinality"/ );
    } );

test( 'La categoría Supuestos lista las entradas del elemento y permite añadir', () => {
    const state = interfaceState();

    state.model = addAssumption( state.model, {
        kind: 'enunciado',
        text: 'Cada socio tiene un correo <propio>.',
        elementId: state.model.tables[0].id
        } );
    state.model = addAssumption( state.model, {text: 'Supuesto global.'} );
    state.category = 'assumptions';

    const html = renderProperties( state.model, state );

    assert.match( html, /data-category="assumptions"[^>]*aria-pressed="true"/ );
    assert.match( html, /Semántica del enunciado/ );
    assert.match( html, /Cada socio tiene un correo &lt;propio&gt;\./ );
    assert.doesNotMatch( html, /Supuesto global\./, 'los globales no cuelgan de la entidad' );
    assert.match( html, /data-action="edit-assumption" data-assumption-id="[^"]+"/ );
    assert.match( html, /data-action="assumption"/ );
    } );

test( 'La celda de tipo es una lista estándar por categoría con Otro… y el valor actual', () => {
    const state = interfaceState();

    state.model = updateTable( state.model, state.model.tables[0].id, {name: 'Socio'} );
    state.model.tables[0].columns[1].type = 'VARCHAR(80)';
    state.category = 'columns';

    const html = renderProperties( state.model, state );

    assert.match( html, /<select aria-label="Tipo de datos"[^>]*data-type-select/ );
    assert.match( html, /<optgroup label="Texto">/ );
    assert.match( html, /<optgroup label="Numérico">/ );
    assert.match( html, /<optgroup label="Temporal">/ );
    assert.doesNotMatch( html, /<option value="INTEGER"/, 'el perfil del curso no ofrece INTEGER' );
    assert.match( html, /<optgroup label="Actual"><option value="VARCHAR\(80\)"\s+selected>/ );
    assert.match( html, /<option value="__otro__" class="type-other">Otro…<\/option>/ );
    assert.match( html, /<input aria-label="Tipo de datos escrito"[^>]*value="VARCHAR\(80\)"[^>]*hidden/ );
    assert.doesNotMatch( html, /datalist/ );

    state.model = {...state.model, profile: 'general'};
    assert.match( renderProperties( state.model, state ), /<option value="INTEGER"/ );
    } );
