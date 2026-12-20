import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applicationHarness } from './support/application.js';
import {
    exampleDocument,
    emptyDocument,
    addAssumption,
    addConceptualEntity,
    addConceptualRelationship,
    moveDiagramElement,
    setDiagramMode
    } from '../src/domain/model.js';
import { libraryDocument } from '../src/domain/library.js';
import { tableHeight, diagramScene } from '../src/ui/diagram.js';

test( 'Arrastrar un rótulo FK conserva posición, historial y semántica con pan y zoom', async () => {
    const initial = exampleDocument();
    const relation = initial.relationships[0];
    const edge = diagramScene( initial ).edges[0];
    const reference = edge.ref;
    const app = await applicationHarness(
            528,
            JSON.stringify( initial ),
            {left: 215, top: 180, width: 735}
            );

    await app.click({action: 'properties'});
    await app.click({action: 'zoom-out'});

    const start = {x: edge.caption.bounds.x + 5, y: edge.caption.bounds.y + 5};

    app.pointer( 'pointerdown', reference, start );
    app.pointer( 'pointermove', reference, {x: 1105, y: 855} );
    await app.flushTimers();

    assert.equal( app.element( '#properties-pane' ).hidden, true );
    assert.equal( app.writes.length, 0, 'La previsualización no debe guardar.' );

    app.pointer( 'pointerup', reference, {x: 1105, y: 855} );
    await app.flushTimers();

    const moved = JSON.parse( app.saved() );

    assert.deepEqual( moved.presentation.relational[relation.id], {x: 1100, y: 850} );
    assert.deepEqual( moved.tables, initial.tables );
    assert.deepEqual( moved.relationships, initial.relationships );
    assert.deepEqual( moved.presentation.chen, initial.presentation.chen );
    assert.equal( app.writes.length, 1, 'Soltar el rótulo guarda una sola operación.' );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );

    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), moved );

    await app.click({mode: 'chen'});
    await app.click({mode: 'relational'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), moved );

    const reopened = await applicationHarness( 528, app.saved() );
    const caption = diagramScene( JSON.parse( reopened.saved() ) ).edges[0].caption;

    assert.equal( caption.bounds.x, 1100 );
    assert.equal( caption.bounds.y, 850 );
    assert.match( reopened.element( '#viewport' ).innerHTML, /x="1100" y="850"/ );
    } );

test( 'Atributo en entidad proyectada abre Definición y evita nombres repetidos', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const owner = initial.tables[1];
    owner.columns[1].name = 'Atributo';
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({select: owner.id});
    await app.click({category: 'notes'});
    await app.click({action: 'properties'});
    assert.equal( app.element( '#properties-pane' ).hidden, true );

    await app.click({action: 'conceptual-attribute'});
    await app.flushTimers();
    const first = JSON.parse( app.saved() );
    const attribute = first.conceptual.attributes[0];

    assert.equal( app.element( '#dialog' ).open, false );
    assert.equal( app.element( '#properties-pane' ).hidden, false );
    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="name"/ );
    assert.equal( first.conceptual.attributes.length, 1 );
    assert.equal( app.element( '#properties-name' ).textContent, `— ${attribute.name}` );
    assert.equal( attribute.ownerKind, 'entity' );
    assert.equal( attribute.ownerId, owner.id );
    assert.ok( attribute.name.trim() );
    assert.notEqual( attribute.name.toLowerCase(), 'atributo' );

    await app.click({select: owner.id});
    await app.click({action: 'conceptual-attribute'});
    await app.flushTimers();
    const second = JSON.parse( app.saved() );
    const attributes = second.conceptual.attributes;

    assert.equal( attributes.length, 2 );
    assert.equal( attributes[1].ownerId, owner.id );
    assert.ok( attributes[1].name.trim() );
    assert.notEqual( attributes[1].name.toLowerCase(), attribute.name.toLowerCase() );
    assert.equal( second.tables[1].columns.length, owner.columns.length + 2 );
    assert.deepEqual( second.tables[0], initial.tables[0] );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), first );

    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), second );
    } );

test( 'Sin selección, Atributo permite elegir la entidad en el diálogo', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({action: 'entity'});
    await app.click({action: 'undo'});
    assert.equal( app.element( '#properties-name' ).textContent, '' );

    await app.click({action: 'conceptual-attribute'});
    const dialog = app.element( '#dialog' );

    assert.equal( dialog.open, true );
    assert.match( dialog.innerHTML, /Nuevo atributo conceptual/ );
    assert.ok( dialog.innerHTML.includes( `value="entity:${initial.tables[1].id}"` ) );
    await app.click({action: 'close-dialog'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'Marcar y desmarcar Derivado en Definición conserva la columna', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const owner = initial.tables[0];
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({select: owner.id});
    await app.click({action: 'conceptual-attribute'});
    app.change( {field: 'name'}, 'edad', 'text' );
    await app.flushTimers();
    const created = JSON.parse( app.saved() );

    assert.equal( app.element( '#properties-name' ).textContent, '— edad' );
    assert.equal( created.tables[0].columns.at( -1 ).name, 'edad' );
    assert.equal( created.conceptual.attributes[0].type, 'NUMBER' );

    app.change( {field: 'derived'}, true, 'checkbox' );
    await app.flushTimers();
    const derived = JSON.parse( app.saved() );

    assert.equal( derived.conceptual.attributes[0].derived, true );
    assert.equal( derived.conceptual.attributes[0].translation.kind, 'stored' );
    assert.deepEqual( derived.tables[0].columns, created.tables[0].columns );

    app.change( {field: 'derived'}, false, 'checkbox' );
    await app.flushTimers();
    const simple = JSON.parse( app.saved() );

    assert.equal( simple.conceptual.attributes[0].derived, false );
    assert.equal( simple.conceptual.attributes[0].translation.kind, 'column' );
    assert.deepEqual( simple.tables[0].columns, created.tables[0].columns );
    } );

test( 'Multivaluado GUI materializa, deshace, rehace y reabre el JSON descargado', async () => {
    const app = await applicationHarness();

    await app.click({action: 'new'});
    await app.click({mode: 'chen'});
    await app.click({action: 'entity'});
    await app.flushTimers();
    const created = JSON.parse( app.saved() );
    const owner = created.conceptual.entities[0];

    await app.click({action: 'conceptual-attribute'});
    assert.equal( app.element( '#dialog' ).open, false );
    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="multivalued"/ );

    app.change( {field: 'name'}, 'telefono', 'text' );
    app.change( {field: 'type'}, 'VARCHAR(24)', 'text' );
    app.change( {field: 'multivalued'}, true, 'checkbox' );
    await app.flushTimers();
    const pending = JSON.parse( app.saved() );
    const attribute = pending.conceptual.attributes.at( -1 );

    assert.equal( attribute.ownerId, owner.id );
    assert.equal( attribute.name, 'telefono' );
    assert.equal( attribute.type, 'VARCHAR(24)' );
    assert.equal( attribute.multivalued, true );
    assert.deepEqual( pending.tables[0].columns, created.tables[0].columns );
    assert.match( app.element( '#properties-body' ).innerHTML, /Multivaluado → Tabla auxiliar/ );
    await app.click({action: 'materialize'});
    assert.match( app.element( '#dialog' ).innerHTML, /PK: clave propietaria completa/ );
    app.submit({tableName: 'Telefonos'});
    await app.flushTimers();
    const materialized = JSON.parse( app.saved() );

    assert.equal( materialized.tables.length, pending.tables.length + 1 );
    assert.equal( materialized.conceptual.attributes.at( -1 ).id, attribute.id );
    assert.equal( materialized.conceptual.attributes.at( -1 ).translation.kind, 'multivalued-table' );
    assert.match( app.element( '#properties-body' ).innerHTML, /Telefonos.*PK:/s );
    assert.match( app.element( '#properties-body' ).innerHTML, /FK:/ );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), pending );

    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), materialized );

    await app.click({action: 'save'});
    const json = await app.downloads.at( -1 ).text();

    assert.deepEqual( JSON.parse( json ), materialized );
    await app.click({action: 'new'});
    await app.listeners.get( '#open-file:change' )({target: {
        files: [{size: json.length, text: async () => json}],
        value: 'telefonos.databasic.json'
        }});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), materialized );

    await app.click({mode: 'relational'});
    assert.match( app.element( '#viewport' ).innerHTML, /Telefonos/ );
    await app.click({action: 'sql'});
    assert.match( app.element( '#dialog' ).innerHTML, /FOREIGN KEY/ );
    } );

test( 'La FK generada acepta CASCADE y conserva política tras rematerializar y reabrir', async () => {
    const initial = setDiagramMode(
            JSON.parse( await readFile(
                    new URL( '../examples/00-nucleo.databasic.json', import.meta.url ),
                    'utf8'
                    ) ),
            'relational'
            );
    const relation = initial.relationships.find( item => item.forward === 'Coordina' );
    const source = initial.conceptual.relationships.find( item => item.name === 'Coordina' );
    const edge = diagramScene( initial ).edges.find( item => item.ref.id === relation.id );
    const point = {x: edge.caption.bounds.x + 5, y: edge.caption.bounds.y + 5};
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    app.pointer( 'pointerdown', edge.ref, point );
    app.pointer( 'pointerup', edge.ref, point );
    await app.click({category: 'referential'});
    assert.match( app.element( '#properties-body' ).innerHTML, /Acción referencial/ );
    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="onDelete"/ );
    assert.ok( app.element( '#properties-body' ).innerHTML.includes( `data-origin="${source.id}"` ) );
    app.change( {field: 'onDelete'}, 'CASCADE' );
    await app.flushTimers();
    const deletePolicy = JSON.parse( app.saved() );

    assert.equal( deletePolicy.relationships[0].onDelete, 'CASCADE' );
    assert.equal( deletePolicy.relationships[0].id, relation.id );
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), deletePolicy );

    app.pointer( 'pointerdown', edge.ref, point );
    app.pointer( 'pointerup', edge.ref, point );
    await app.click({category: 'referential'});
    app.change( {field: 'onUpdate'}, 'CASCADE' );
    await app.flushTimers();
    const policy = JSON.parse( app.saved() );

    assert.equal( policy.relationships[0].onUpdate, 'CASCADE' );
    app.change( {field: 'onDelete'}, 'SET NULL' );
    assert.match( app.element( '#toast' ).textContent, /SET NULL/ );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), policy );
    assert.match(
            app.element( '#properties-body' ).innerHTML,
            /value="CASCADE"\s+selected/
            );

    await app.click({category: 'misc'});
    app.change( {field: 'optional'}, true, 'checkbox' );
    assert.match( app.element( '#toast' ).textContent, /origen|Chen|conceptual/i );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), policy );
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), deletePolicy );
    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), policy );

    await app.click({action: 'save'});
    const checkpoint = await app.downloads.at( -1 ).text();

    assert.deepEqual( JSON.parse( checkpoint ), policy );
    await app.click({origin: source.id});
    assert.match( app.element( '#properties-body' ).innerHTML, /Conceptual nativo/ );
    assert.match( app.element( '#properties-body' ).innerHTML, /value="coordinadora"/ );
    await app.click({action: 'materialize'});
    app.submit({
        translationKind: 'foreign-key',
        childParticipationId: source.translation.childParticipationId
        });
    await app.click({mode: 'relational'});
    await app.flushTimers();
    const rematerialized = JSON.parse( app.saved() );

    assert.deepEqual( rematerialized.relationships, policy.relationships );
    assert.deepEqual( rematerialized.traces, policy.traces );
    await app.click({action: 'save'});
    const json = await app.downloads.at( -1 ).text();
    const reopened = await applicationHarness( 500, json );

    await reopened.click({action: 'sql'});
    assert.match( reopened.element( '#dialog' ).innerHTML, /ON DELETE CASCADE/ );
    assert.match( reopened.element( '#dialog' ).innerHTML, /ON UPDATE CASCADE/ );
    } );

async function nameRelationshipAndRoles(
        app,
        name,
        roles
        ) {
    app.change( {field: 'name'}, name, 'text' );
    await app.flushTimers();
    const relation = JSON.parse( app.saved() ).conceptual.relationships.at( -1 );

    for (const [index, part] of relation.participations.entries()) {
        app.change( {participation: part.id, field: 'role'}, roles[index], 'text' );
        }

    await app.flushTimers();
    return JSON.parse( app.saved() ).conceptual.relationships.at( -1 );
    }

test( 'Relación preselecciona la entidad y permite cancelar sin guardar', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const app = await applicationHarness( 500, JSON.stringify( initial ) );
    const selected = initial.tables[2].id;

    await app.click({select: selected});
    await app.click({action: 'conceptual-relationship'});
    const dialog = app.element( '#dialog' );
    const fields = [...dialog.innerHTML.matchAll( /name="([^"]+)"/g )];
    const [first, second, third] = dialog.innerHTML.match( /<select\b.*?<\/select>/gs );

    assert.deepEqual( fields.map( match => match[1] ), ['entity0', 'entity1', 'entity2'] );
    assert.match( first, new RegExp( `value="${selected}"\\s+selected` ) );
    assert.doesNotMatch( first + second, /disabled/ );
    assert.match( third, /disabled/ );
    assert.match( dialog.innerHTML, /data-third-toggle[^>]*>\s*\+?\s*Añadir tercera entidad/ );
    assert.match( dialog.innerHTML, /<label[^>]*hidden[^>]*>[^<]*<select[^>]*name="entity2"/ );

    await app.click({action: 'close-dialog'});
    await app.flushTimers();
    assert.equal( dialog.open, false );
    assert.equal( app.writes.length, 0 );
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'Relación abre Propiedades y distingue los roles de una reflexiva', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const [first, second] = initial.tables;
    const app = await applicationHarness( 500, JSON.stringify( initial ) );
    const panel = app.element( '#properties-pane' );

    await app.click({action: 'properties'});
    assert.equal( panel.hidden, true );
    await app.click({action: 'conceptual-relationship'});
    app.submit({entity0: first.id, entity1: second.id});
    await app.flushTimers();
    const [binary] = JSON.parse( app.saved() ).conceptual.relationships;
    const html = app.element( '#properties-body' ).innerHTML;

    assert.equal( panel.hidden, false );
    assert.equal( binary.name, 'Relación1' );
    assert.match( html, /data-field="name"/ );
    assert.match( html, /data-field="cardinalityLabel"/ );
    assert.equal( binary.participations.length, 2 );

    for (const part of binary.participations) {
        assert.deepEqual( [part.role, part.min, part.max], ['', 0, null] );
        }

    await app.click({category: 'translation'});
    await app.click({action: 'materialize'});
    const dialog = app.element( '#dialog' ).innerHTML;

    assert.ok( dialog.includes( `Clave de ${first.conceptualName}` ) );
    assert.ok( dialog.includes( `Clave de ${second.conceptualName}` ) );
    await app.click({action: 'close-dialog'});

    await app.click({action: 'conceptual-relationship'});
    app.submit({entity0: first.id, entity1: first.id});
    await app.flushTimers();
    const [, recursive] = JSON.parse( app.saved() ).conceptual.relationships;

    assert.equal( recursive.name, 'Relación2' );
    assert.deepEqual( recursive.participations.map( part => part.role ), ['rol1', 'rol2'] );
    } );

test( 'Ternaria GUI separa límites, identidad y contexto global o por período', async () => {
    const app = await applicationHarness();

    await app.click({action: 'new'});
    await app.click({mode: 'chen'});

    for (let index = 0; index < 3; index += 1) {
        await app.click({action: 'entity'});
        }

    await app.flushTimers();
    const entities = JSON.parse( app.saved() ).conceptual.entities;

    await app.click({action: 'conceptual-relationship'});
    app.submit({
        entity0: entities[0].id,
        entity1: entities[1].id,
        entity2: entities[2].id
        });
    const relation = await nameRelationshipAndRoles(
            app,
            'Observa',
            ['persona', 'instrumento', 'sesion']
            );

    assert.match( app.element( '#properties-body' ).innerHTML, /Cardinalidad/ );
    assert.deepEqual(
            relation.participations.map( part => part.cardinality ),
            [null, null, null]
            );
    assert.deepEqual( cardinalityLabels( app ), [null, null, null] );

    for (const [index, part] of relation.participations.entries()) {
        app.change(
                {participation: part.id, field: 'cardinalityLabel'},
                index === 0 ? '1' : 'N',
                'text'
                );
        }

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        owner: `relationship:${relation.id}`,
        name: 'periodo',
        typeFamily: 'DATE',
        structure: 'simple',
        required: 'on',
        parentAttributeId: '',
        derivation: '',
        defaultValue: '',
        notes: ''
        });
    await app.flushTimers();
    const period = JSON.parse( app.saved() ).conceptual.attributes.at( -1 );
    const identity = {
        translationKind: 'association',
        tableName: 'Observaciones',
        participationIds: relation.participations.map( part => part.id ),
        attributeIds: [period.id]
        };

    await app.click({select: relation.id});
    await app.click({action: 'materialize'});
    assert.match( app.element( '#dialog' ).innerHTML, /Identidad de cada ocurrencia/ );
    assert.match( app.element( '#dialog' ).innerHTML, /Ámbito explícito/ );
    app.submit({...identity, cardinalityContext: ''});
    await app.flushTimers();
    const incomplete = JSON.parse( app.saved() );

    assert.equal( (incomplete.tables.at( -1 ).alternateKeys || []).length, 0 );
    assert.match( app.element( '#viewport' ).innerHTML, /Ámbito pendiente/ );
    await app.click({action: 'sql'});
    assert.match( app.element( '#toast' ).textContent, /contexto global o temporal/ );

    await app.click({action: 'materialize'});
    app.submit({...identity, cardinalityContext: 'attributes'}, /Selecciona al menos un atributo/ );
    assert.equal( app.element( '#dialog' ).open, true );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), incomplete );

    app.submit({...identity, cardinalityContext: 'global'});
    await app.flushTimers();
    const global = JSON.parse( app.saved() );
    const globalKey = global.tables.at( -1 ).alternateKeys[0];

    assert.equal( globalKey.columns.length, 2 );
    assert.deepEqual( global.conceptual.relationships[0].translation.cardinalityContextAttributeIds, [] );
    assert.equal( global.conceptual.relationships[0].participations[0].max, null );
    assert.match( app.element( '#viewport' ).innerHTML, /Ámbito global/ );

    await app.click({action: 'materialize'});
    app.submit({
        ...identity,
        cardinalityContext: 'attributes',
        contextAttributeIds: [period.id]
        });
    await app.flushTimers();
    const temporal = JSON.parse( app.saved() );
    const temporalKey = temporal.tables.at( -1 ).alternateKeys[0];

    assert.equal( temporalKey.id, globalKey.id );
    assert.equal( temporalKey.columns.length, 3 );
    assert.deepEqual(
            temporal.conceptual.relationships[0].translation.key,
            {
                participationIds: identity.participationIds,
                attributeIds: identity.attributeIds
                }
            );
    assert.match( app.element( '#viewport' ).innerHTML, /Ámbito por periodo/ );
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), global );
    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), temporal );
    await app.click({action: 'save'});
    const reopened = await applicationHarness( 500, await app.downloads.at( -1 ).text() );

    await reopened.click({action: 'sql'});
    assert.match( reopened.element( '#dialog' ).innerHTML, /UNIQUE/ );
    } );

test( 'Jerarquía GUI rechaza PK local, permite corregirla y preserva columna e historial', async () => {
    const app = await applicationHarness();

    await app.click({action: 'new'});
    await app.click({mode: 'chen'});
    await app.click({action: 'entity'});
    await app.click({action: 'entity'});
    await app.flushTimers();
    const entities = JSON.parse( app.saved() ).conceptual.entities;

    await app.click({action: 'generalization'});
    app.submit({
        supertypeId: entities[0].id,
        subtypeIds: [entities[1].id],
        disjoint: 'on',
        total: 'on',
        notes: 'Prueba de herencia'
        });
    await app.flushTimers();
    const pending = JSON.parse( app.saved() );
    const generalization = pending.conceptual.generalizations[0];
    const localAttribute = pending.conceptual.attributes.find(
            attribute => attribute.ownerId === entities[1].id && attribute.primary
            );
    const localTrace = pending.traces.find( trace => trace.sourceId === localAttribute.id );

    await app.click({action: 'materialize'});
    assert.match( app.element( '#dialog' ).innerHTML, /desmarca Clave/ );
    app.submit({}, /PK local|clave.*local|primaria.*local/i );
    assert.equal( app.element( '#dialog' ).open, true );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), pending );

    await app.click({action: 'close-dialog'});
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).conceptual.generalizations.length, 0 );
    await app.click({action: 'redo'});
    await app.click({select: localAttribute.id});
    await app.click({action: 'edit-attribute'});
    app.submit({
        name: 'codigo_local',
        typeFamily: 'NUMBER',
        structure: 'simple',
        required: 'on',
        parentAttributeId: '',
        derivation: '',
        defaultValue: '',
        notes: 'Columna conservada sin afirmar unicidad'
        });
    await app.flushTimers();
    const corrected = JSON.parse( app.saved() );
    const localColumn = corrected.tables[1].columns.find( column => column.id === localTrace.targetId );

    assert.equal( localColumn.name, 'codigo_local' );
    assert.equal( localColumn.primary, false );
    await app.click({select: generalization.id});
    await app.click({action: 'materialize'});
    app.submit({});
    await app.flushTimers();
    const materialized = JSON.parse( app.saved() );

    assert.equal( materialized.conceptual.generalizations[0].translation.kind, 'class-tables' );
    assert.equal( materialized.tables[1].columns.find( column => column.id === localColumn.id ).name, 'codigo_local' );
    assert.equal( materialized.tables[1].columns.filter( column => column.primary ).length, 1 );
    assert.match( app.element( '#properties-body' ).innerHTML, /FK:/ );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), corrected );
    await app.click({action: 'redo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), materialized );

    await app.click({select: generalization.id});
    await app.click({action: 'edit-generalization'});
    app.submit({
        supertypeId: entities[0].id,
        subtypeIds: [entities[1].id],
        notes: 'Ahora solapada y parcial'
        });
    await app.flushTimers();
    const edited = JSON.parse( app.saved() );

    assert.equal( edited.conceptual.generalizations[0].translation.kind, 'class-tables' );
    assert.deepEqual( edited.tables, materialized.tables );
    await app.click({action: 'save'});
    const json = await app.downloads.at( -1 ).text();
    const reopened = await applicationHarness( 500, json );

    assert.match( reopened.element( '#viewport' ).innerHTML, /codigo_local/ );
    await reopened.click({action: 'sql'});
    assert.match(
            reopened.element( '#dialog' ).innerHTML,
            /FOREIGN KEY/,
            reopened.element( '#toast' ).textContent
            );
    } );

test( 'Soltar un rombo Chen sobre una entidad conserva una posición libre y deshacible', async () => {
    let initial = emptyDocument( 'course' );

    for (const [index, name] of ['Persona', 'Actividad'].entries()) {
        initial = addConceptualEntity(
                initial,
                {name},
                {x: 100 + index * 700, y: 200}
                );
        }

    initial = addConceptualRelationship( initial, {
        name: 'Inscripcion',
        participations: initial.conceptual.entities.map(
                entity => ({entityId: entity.id, role: entity.name, min: 0, max: null})
                )
        });
    initial = setDiagramMode( initial, 'chen' );
    const relation = initial.conceptual.relationships[0];

    initial = moveDiagramElement( initial, relation.id, {x: 400, y: 50} );
    const node = diagramScene( initial ).nodes.find( item => item.ref.id === relation.id );
    const app = await applicationHarness( 700, JSON.stringify( initial ) );

    app.pointer( 'pointerdown', node.ref, {x: node.x + 20, y: node.y + 20} );
    app.pointer( 'pointermove', node.ref, {x: 120, y: 220} );
    app.pointer( 'pointerup', node.ref, {x: 120, y: 220} );
    await app.flushTimers();

    const moved = JSON.parse( app.saved() );
    const scene = diagramScene( moved );
    const placed = scene.nodes.find( item => item.ref.id === relation.id );

    assert.notDeepEqual( moved.presentation.chen[relation.id], {x: 100, y: 200} );

    for (const other of scene.nodes.filter( item => item.id !== placed.id )) {
        assert.ok(
                placed.x + placed.width <= other.x
                    || other.x + other.width <= placed.x
                    || placed.y + placed.height + 30 <= other.y
                    || other.y + other.height <= placed.y,
                'La relación pendiente no debe tapar una entidad ni otro nodo.'
                );
        }

    assert.deepEqual( moved.tables, initial.tables );
    assert.deepEqual( moved.relationships, initial.relationships );
    assert.deepEqual( moved.conceptual, initial.conceptual );
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'Cancelar el arrastre no guarda y un clic sigue abriendo propiedades', async () => {
    for (const mode of ['relational', 'chen']) {
        const initial = setDiagramMode( exampleDocument(), mode );
        const scene = diagramScene( initial );
        const item = mode === 'relational'
            ? scene.edges[0]
            : scene.nodes.find( node => node.kind === 'chen-relationship' );
        const bounds = item.caption?.bounds || item;
        const point = {x: bounds.x + 10, y: bounds.y + 10};
        const app = await applicationHarness( 528, JSON.stringify( initial ) );

        await app.click({action: 'properties'});
        app.pointer( 'pointerdown', item.ref, point );
        app.pointer( 'pointermove', item.ref, {x: 1500, y: 1000} );
        app.pointer( 'pointercancel', item.ref, point );
        await app.flushTimers();

        assert.equal( app.writes.length, 0 );
        assert.deepEqual( JSON.parse( app.saved() ), initial );
        assert.equal( app.element( '#properties-pane' ).hidden, true );

        app.pointer( 'pointerdown', item.ref, point );
        app.pointer( 'pointerup', item.ref, point );
        assert.equal( app.element( '#properties-pane' ).hidden, false );
        assert.equal( app.writes.length, 0 );
        }
    } );

test( 'Escape cancela el arrastre antes de soltar sin guardar ni crear historial', async () => {
    const initial = exampleDocument();
    const edge = diagramScene( initial ).edges[0];
    const point = {x: edge.caption.bounds.x + 10, y: edge.caption.bounds.y + 10};
    const app = await applicationHarness( 528, JSON.stringify( initial ) );

    app.pointer( 'pointerdown', edge.ref, point );
    app.pointer( 'pointermove', edge.ref, {x: 1500, y: 1000} );
    app.listeners.get( 'document:keydown' )({key: 'Escape'});
    app.pointer( 'pointerup', edge.ref, {x: 1500, y: 1000} );
    await app.flushTimers();
    await app.click({action: 'undo'});
    await app.flushTimers();

    assert.equal( app.writes.length, 0 );
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'Volver al origen del arrastre descarta el destino intermedio sin guardar', async () => {
    for (const mode of ['relational', 'chen']) {
        const initial = setDiagramMode( exampleDocument(), mode );
        const scene = diagramScene( initial );
        const item = mode === 'relational'
            ? scene.edges[0]
            : scene.nodes.find( node => node.kind === 'chen-relationship' );
        const bounds = item.caption?.bounds || item;
        const point = {x: bounds.x + 10, y: bounds.y + 10};
        const app = await applicationHarness( 528, JSON.stringify( initial ) );

        await app.click({action: 'properties'});
        app.pointer( 'pointerdown', item.ref, point );
        app.pointer( 'pointermove', item.ref, {x: 1500, y: 1000} );
        app.pointer( 'pointermove', item.ref, point );
        app.pointer( 'pointerup', item.ref, point );
        await app.flushTimers();

        assert.equal( app.writes.length, 0 );
        assert.equal( app.element( '#properties-pane' ).hidden, true );
        assert.deepEqual( JSON.parse( app.saved() ), initial );
        }
    } );

test( 'Borrar durante un arrastre cancela la previsualización y se deshace en un paso', async () => {
    const initial = exampleDocument();
    const edge = diagramScene( initial ).edges[0];
    const point = {x: edge.caption.bounds.x + 10, y: edge.caption.bounds.y + 10};
    const app = await applicationHarness( 528, JSON.stringify( initial ) );

    app.pointer( 'pointerdown', edge.ref, point );
    app.pointer( 'pointermove', edge.ref, {x: 1500, y: 1000} );
    app.listeners.get( 'document:keydown' )({
        key: 'Delete',
        preventDefault() {},
        target: {closest: () => null}
        });
    assert.doesNotThrow( () => app.pointer( 'pointerup', edge.ref, point ) );
    await app.flushTimers();

    const removed = JSON.parse( app.saved() );

    assert.equal( removed.relationships.some( item => item.id === edge.ref.id ), false );
    assert.deepEqual( removed.presentation.relational, {} );
    assert.doesNotMatch( app.element( '#toast' ).textContent, /no existe/ );
    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'Distribuir vuelve a colocar los rótulos manuales y permite deshacerlo', async () => {
    const fixture = exampleDocument();
    const initial = moveDiagramElement(
            fixture,
            fixture.relationships[0].id,
            {x: 1100, y: 850}
            );
    const scene = diagramScene( initial );
    let finishLayout;
    const layoutDone = new Promise( resolve => { finishLayout = resolve; } );
    const viz = {
        instance: async () => ({
            renderJSON: () => {
                finishLayout();

                return {
                    bb: '0,0,2000,2000',
                    objects: scene.nodes.map( node => ({
                        name: node.id,
                        pos: `${node.x + node.width / 2 - 50},${2050 - node.y - node.height / 2}`
                        }) )
                    };
                }
            })
        };
    const app = await applicationHarness( 700, JSON.stringify( initial ), {}, {viz} );

    await app.click({action: 'layout'});
    await layoutDone;
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ).presentation.relational, {} );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), initial );
    } );

test( 'La aplicación arranca y permite crear, editar, deshacer, rehacer y guardar', async () => {
    const app = await applicationHarness();

    assert.match( app.element( '#model-count' ).textContent, /^5 tablas/ );
    assert.match( app.element( '#viewport' ).innerHTML, /LibroTema/ );
    assert.doesNotMatch( app.element( '#viewport' ).innerHTML, /Usuario|Socio|Prestamo/ );

    await app.click({action: 'entity'});

    assert.match( app.element( '#model-count' ).textContent, /^6 tablas/ );

    await app.click({category: 'columns'});
    await app.click({action: 'add-column'});

    assert.match( app.element( '#properties-body' ).innerHTML, /columna1/ );

    await app.click({action: 'undo'});

    assert.ok( !app.element( '#viewport' ).innerHTML.includes( 'columna1' ) );

    await app.click({action: 'redo'});
    await app.flushTimers();

    const saved = JSON.parse( app.saved() );

    assert.equal( saved.tables.length, 6 );
    assert.equal( saved.tables.at( -1 ).columns.length, 2 );
    assert.match( app.element( '#save-status' ).textContent, /Guardado/ );
    } );

test(
        'Ajustar el dibujo deja visibles las tablas bajo la barra flotante',
        async () => {
            const height = 260;
            const app = await applicationHarness( height );

            await app.click({action: 'fit'});

            const transform = app.element( '#viewport' ).attributes.transform;
            const match = transform.match(
                    /translate\(([^,]+),([^\)]+)\) scale\(([^\)]+)\)/
                    );

            assert.ok(
                    match,
                    'El lienzo debe tener una transformación visible.'
                    );

            const offsetY = Number( match[2] );
            const zoom = Number( match[3] );

            for (const table of libraryDocument().tables) {
                const top = offsetY + table.y * zoom;
                const bottom = top + tableHeight( table ) * zoom;

                assert.ok(
                        top >= 76,
                        'Una tabla no debe quedar detrás de las herramientas.'
                        );
                assert.ok(
                        bottom <= height,
                        'Una tabla no debe quedar bajo el borde del lienzo.'
                        );
                }
            }
        );

test( 'La selección del lienzo permite crear una relación y abrir sus propiedades', async () => {
    const app = await applicationHarness();

    await app.click({action: 'entity'});
    await app.click({action: 'relationship'});

    const tableIds = [...app.element( '#viewport' ).innerHTML.matchAll( /data-table-id="([^"]+)"/g )]
        .map( match => match[1] );

    for (const id of [tableIds[0], tableIds.at( -1 )]) {
        app.listeners.get( '#canvas:pointerdown' )({
            button: 0,
            clientX: 300,
            clientY: 100,
            pointerId: 1,
            preventDefault() {},
            target: {
                closest: selector => selector === '[data-table-id]'
                    ? {dataset: {tableId: id}}
                    : null
                }
            });
        }

    assert.match( app.element( '#model-count' ).textContent, /5 relaciones/ );
    assert.match( app.element( '#properties-body' ).innerHTML, /Columna secundaria/ );

    await app.click({category: 'misc'});

    assert.match( app.element( '#properties-body' ).innerHTML, /Exactamente uno/ );
    } );

test( 'Las opciones del documento y la vista de SQL abren las ventanas correctas', async () => {
    const app = await applicationHarness();

    await app.click({action: 'display'});

    assert.equal( app.element( '#dialog' ).open, true );
    assert.match( app.element( '#dialog' ).innerHTML, /Opciones del documento/ );
    assert.match( app.element( '#dialog' ).innerHTML, /Patas de cuervo/ );

    await app.click({action: 'close-dialog'});
    await app.click({action: 'sql'});

    assert.match( app.element( '#dialog' ).innerHTML, /CREATE TABLE/ );
    assert.match( app.element( '#dialog' ).innerHTML, /FOREIGN KEY/ );
    } );


test( 'El arranque conserva escala legible y tres altas no se superponen', async () => {
    const app = await applicationHarness();

    assert.match( app.element( '#viewport' ).attributes.transform, /scale\(1\)/ );

    for (let index = 0; index < 3; index += 1) {
        await app.click({action: 'entity'});
        }

    await app.flushTimers();
    const added = JSON.parse( app.saved() ).tables.slice( -3 );

    assert.equal( new Set( added.map( table => `${table.x},${table.y}` ) ).size, 3 );
    } );

test( 'Opciones del documento conserva modo y notación como texto', async () => {
    const app = await applicationHarness();

    await app.click({mode: 'chen'});
    await app.click({action: 'display'});
    app.submit({
        names: 'physical',
        notation: 'idef1x',
        types: 'on',
        keys: 'on',
        required: 'on',
        grid: 'on'
        });
    await app.flushTimers();

    const saved = JSON.parse( app.saved() );

    assert.equal( saved.display.mode, 'chen' );
    assert.equal( saved.display.notation, 'idef1x' );
    assert.equal( typeof saved.display.types, 'boolean' );
    } );

test( 'Chen edita N:N entre tablas existentes y materializa una clave elegida', async () => {
    const original = exampleDocument();
    const app = await applicationHarness( 500, JSON.stringify( original ) );

    await app.click({mode: 'chen'});
    await app.click({action: 'conceptual-relationship'});
    app.submit({entity0: original.tables[0].id, entity1: original.tables[2].id});
    const relation = await nameRelationshipAndRoles( app, 'Lectura', ['lector', 'obra'] );
    let saved = JSON.parse( app.saved() );

    assert.equal( saved.tables.length, original.tables.length );
    assert.equal( relation.translation, null );
    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="cardinalityLabel"/ );

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        owner: `relationship:${relation.id}`,
        name: 'periodo', typeFamily: 'DATE', structure: 'simple',
        parentAttributeId: '', derivation: '', defaultValue: '', notes: ''
        });
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    const attribute = saved.conceptual.attributes.at( -1 );

    await app.click({select: relation.id});
    await app.click({action: 'materialize'});
    app.submit({
        translationKind: 'association', tableName: 'Lectura',
        participationIds: relation.participations.map( part => part.id ),
        attributeIds: [attribute.id]
        });
    await app.flushTimers();
    const materialized = JSON.parse( app.saved() );

    assert.equal( materialized.tables.length, original.tables.length + 1 );
    assert.equal( materialized.tables.at( -1 ).name, 'Lectura' );
    assert.equal( materialized.conceptual.relationships.at( -1 ).translation.key.attributeIds[0], attribute.id );

    for (let index = 0; index < 10; index += 1) {
        await app.click({mode: index % 2 ? 'chen' : 'relational'});
        }

    await app.flushTimers();
    const alternated = JSON.parse( app.saved() );

    assert.deepEqual( alternated.tables, materialized.tables );
    assert.deepEqual( alternated.conceptual, materialized.conceptual );
    assert.deepEqual( alternated.traces, materialized.traces );
    } );


test( 'Las acciones de revisión y especialización abren y aplican el diálogo correcto', async () => {
    const initial = exampleDocument();
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({mode: 'chen'});

    for (const [action, title] of [
        ['validate', 'Comprobación del modelo'],
        ['generalization', 'Generalización / Especialización'],
        ['conceptual-relationship', 'Nueva relación conceptual'],
        ['alternate-key', 'Nueva clave alternativa']
        ]) {
        await app.click({action});
        assert.match( app.element( '#dialog' ).innerHTML, new RegExp( title ) );
        await app.click({action: 'close-dialog'});
        }

    await app.click({action: 'alternate-key'});
    app.submit({name: 'AK_Nombre', columns: [initial.tables[0].columns[1].id]});
    await app.flushTimers();
    const keyed = JSON.parse( app.saved() ).tables[0];

    assert.equal( keyed.alternateKeys[0].name, 'AK_Nombre' );
    assert.equal( keyed.columns[1].required, true );

    await app.click({action: 'generalization'});
    app.submit({
        supertypeId: initial.tables[0].id,
        subtypeIds: [initial.tables[2].id],
        disjoint: 'on', total: 'on', notes: 'Jerarquía documental'
        });
    await app.flushTimers();
    const created = JSON.parse( app.saved() ).conceptual.generalizations[0];

    assert.equal( created.total, true );
    assert.equal( created.disjoint, true );
    assert.equal( app.element( '#properties-name' ).textContent, '— Especialización de Socio' );

    await app.click({action: 'edit-generalization'});
    assert.match( app.element( '#dialog' ).innerHTML, /Generalización \/ Especialización/ );
    app.submit({
        supertypeId: initial.tables[0].id,
        subtypeIds: [initial.tables[2].id], notes: 'Ahora parcial y solapada'
        });
    await app.flushTimers();

    const updated = JSON.parse( app.saved() ).conceptual.generalizations[0];

    assert.equal( updated.id, created.id );
    assert.equal( updated.total, false );
    assert.equal( updated.disjoint, false );

    await app.click({action: 'entity'});
    await app.flushTimers();
    const native = JSON.parse( app.saved() );

    assert.equal( native.conceptual.entities.length, 1 );
    assert.equal( native.tables.length, initial.tables.length + 1 );
    } );

test( 'Los controles GUI de débil conservan vínculo identificador y clave parcial', async () => {
    let initial = addConceptualEntity( emptyDocument(), {name: 'Hotel'} );
    const owner = initial.conceptual.entities[0].id;

    initial = addConceptualEntity(
            initial,
            {name: 'Habitacion'}
            );
    const dependent = initial.conceptual.entities[1].id;

    initial = addConceptualRelationship( initial, {
        name: 'Identifica',
        participations: [
            {entityId: owner, role: 'hotel', min: 0, max: null},
            {entityId: dependent, role: 'habitacion', min: 1, max: 1}
            ]
        });
    initial = setDiagramMode( initial, 'chen' );
    const relation = initial.conceptual.relationships[0];
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({select: dependent});
    app.change( {field: 'weak'}, true, 'checkbox' );
    app.change( {field: 'ownerEntityId'}, owner );
    const identifier = initial.conceptual.attributes.find( item => item.ownerId === dependent );

    await app.click({select: identifier.id});
    await app.click({action: 'edit-attribute'});
    app.submit({
        name: 'numero', typeFamily: 'NUMBER', structure: 'simple',
        partialKey: 'on', required: 'on', parentAttributeId: '',
        derivation: '', defaultValue: '', notes: ''
        });
    await app.click({select: relation.id});
    await app.click({action: 'materialize'});
    assert.match( app.element( '#dialog' ).innerHTML, /name="identifying"/ );
    app.submit({
        translationKind: 'foreign-key',
        childParticipationId: relation.participations[1].id,
        identifying: 'on'
        });
    await app.click({select: dependent});
    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="weakRelationshipId"/ );
    app.change( {field: 'weakRelationshipId'}, relation.id );
    await app.flushTimers();
    const saved = JSON.parse( app.saved() );

    assert.equal( saved.conceptual.entities[1].translation.kind, 'weak' );
    assert.equal( saved.conceptual.entities[1].translation.relationshipId, relation.id );
    assert.equal( saved.conceptual.relationships[0].translation.identifying, true );
    assert.equal( saved.tables[1].columns.filter( field => field.primary ).length, 2 );
    await app.click({action: 'sql'});
    assert.match( app.element( '#dialog' ).innerHTML, /FOREIGN KEY/ );
    } );

test( 'Compuesto y derivado aplican estrategias GUI y rechazan elección incompatible', async () => {
    const initial = setDiagramMode(
            addConceptualEntity( emptyDocument(), {name: 'Persona'} ),
            'chen'
            );
    const ownerId = initial.conceptual.entities[0].id;
    const app = await applicationHarness( 500, JSON.stringify( initial ) );
    const common = {
        owner: `entity:${ownerId}`, typeFamily: 'NUMBER',
        parentAttributeId: '', derivation: '', defaultValue: '', notes: ''
        };

    await app.click({select: ownerId});
    await app.click({action: 'conceptual-attribute'});
    await app.click({action: 'edit-attribute'});
    assert.match( app.element( '#dialog' ).innerHTML, /Propiedades del atributo/ );
    app.submit({
        ...common, name: 'direccion', structure: 'composite',
        attributeTranslation: 'flatten'
        });
    await app.flushTimers();
    const composite = JSON.parse( app.saved() ).conceptual.attributes.at( -1 );

    assert.equal( composite.translation.kind, 'flatten' );

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        ...common, name: 'calle', typeFamily: 'VARCHAR', typeLength: '100',
        structure: 'simple', parentAttributeId: composite.id
        });
    await app.click({select: composite.id});
    app.change( {field: 'derived'}, true, 'checkbox' );
    await app.flushTimers();
    const changed = JSON.parse( app.saved() );
    const address = changed.conceptual.attributes.find( item => item.id === composite.id );

    assert.equal( address.derived, true );
    assert.equal( address.translation.kind, 'flatten' );
    assert.ok( changed.tables[0].columns.some( field => field.name === 'calle' ) );

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        ...common, name: 'edad', structure: 'simple', derived: 'on',
        derivation: 'Años desde nacimiento', attributeTranslation: 'omit'
        });
    await app.flushTimers();
    const before = JSON.parse( app.saved() );
    const derived = before.conceptual.attributes.at( -1 );

    assert.equal( derived.translation.kind, 'omit' );
    assert.ok( !before.tables[0].columns.some( field => field.name === 'edad' ) );

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        ...common, name: 'simple', structure: 'simple', attributeTranslation: 'flatten'
        }, /requiere atributo compuesto/ );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), before );

    await app.click({select: derived.id});
    await app.click({action: 'edit-attribute'});
    app.submit({
        ...common, name: 'edad', structure: 'simple', derived: 'on',
        derivation: 'Años desde nacimiento', attributeTranslation: 'stored'
        });
    await app.flushTimers();
    const stored = JSON.parse( app.saved() );

    assert.equal( stored.conceptual.attributes.at( -1 ).translation.kind, 'stored' );
    assert.ok( stored.tables[0].columns.some( field => field.name === 'edad' ) );
    } );


test( 'El editor de tipos guarda parámetros, dominio y predeterminado del perfil del curso', async () => {
    const app = await applicationHarness();

    await app.click({action: 'new'});
    await app.click({action: 'entity'});
    await app.click({action: 'add-column'});
    await app.click({action: 'edit-column'});
    app.submit({
        name: 'importe', typeFamily: 'NUMBER', typePrecision: '12', typeScale: '2',
        required: 'on', defaultValue: '0', domainMinimum: '0', domainMaximum: '',
        domainValues: '', domainCheck: '', notes: 'Importe no negativo'
        });
    await app.flushTimers();
    const saved = JSON.parse( app.saved() );
    const field = saved.tables[0].columns.at( -1 );

    assert.equal( saved.profile, 'course' );
    assert.equal( field.type, 'NUMBER(12,2)' );
    assert.equal( field.domain.minimum, 0 );
    assert.equal( field.defaultValue, '0' );

    await app.click({action: 'edit-column'});
    app.submit({
        name: 'importe', typeFamily: 'NUMBER', typePrecision: '', typeScale: '2',
        defaultValue: '0', domainMinimum: '0', notes: ''
        }, /Indica la precisión/ );
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), saved );
    } );

test( 'Una ternaria GUI conserva sus tres roles y el período en la clave elegida', async () => {
    const initial = exampleDocument();
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({mode: 'chen'});
    await app.click({action: 'conceptual-relationship'});
    app.submit({
        entity0: initial.tables[0].id,
        entity1: initial.tables[1].id,
        entity2: initial.tables[2].id
        });
    const relation = await nameRelationshipAndRoles(
            app,
            'Participa',
            ['socio', 'prestamo', 'libro']
            );

    await app.click({action: 'conceptual-attribute'});
    app.submit({
        owner: `relationship:${relation.id}`, name: 'periodo', typeFamily: 'DATE',
        structure: 'simple', parentAttributeId: '', derivation: '', defaultValue: '', notes: ''
        });
    await app.flushTimers();
    const period = JSON.parse( app.saved() ).conceptual.attributes.at( -1 );

    await app.click({select: relation.id});
    await app.click({action: 'materialize'});
    app.submit({
        translationKind: 'association', tableName: 'Participa',
        participationIds: relation.participations.map( part => part.id ),
        attributeIds: [period.id]
        });
    await app.flushTimers();
    const saved = JSON.parse( app.saved() );
    const stored = saved.conceptual.relationships[0];

    assert.equal( stored.participations.length, 3 );
    assert.deepEqual( stored.participations.map( part => part.role ), ['socio', 'prestamo', 'libro'] );
    assert.deepEqual( stored.translation.key.attributeIds, [period.id] );
    assert.equal( saved.relationships.length, initial.relationships.length + 3 );
    assert.equal( saved.tables.at( -1 ).columns.filter( field => field.primary ).length, 4 );
    } );


function assertVisibleTables(
        app,
        model
        ) {
    const rectangle = app.element( '#canvas' ).getBoundingClientRect();
    const transform = app.element( '#viewport' ).attributes.transform.match(
            /translate\(([^,]+),([^)]+)\) scale\(([^)]+)\)/
            );
    const [, x, y, zoom] = transform.map( Number );
    const visible = diagramScene( model ).nodes.map(
            node => ({
                node,
                left: x + node.x * zoom,
                top: y + node.y * zoom,
                right: x + (node.x + node.width) * zoom,
                bottom: y + (node.y + node.height) * zoom
                })
            );

    assert.equal( visible.length, model.tables.length );

    for (const [index, card] of visible.entries()) {
        assert.ok( card.left >= 20, 'El título debe estar dentro del borde izquierdo.' );
        assert.ok( card.right <= rectangle.width - 20, 'La tarjeta debe caber por la derecha.' );
        assert.ok( card.top >= 100, 'El título debe quedar bajo las herramientas.' );
        assert.ok( card.bottom <= rectangle.height - 20, 'La tarjeta debe caber por abajo.' );

        for (const other of visible.slice( index + 1 )) {
            assert.ok(
                    card.right <= other.left || other.right <= card.left
                        || card.bottom <= other.top || other.bottom <= card.top,
                    'Las tarjetas visibles deben poder seleccionarse por separado.'
                    );
            }
        }

    return {visible, zoom};
    }

test( 'Tres entidades de Chen producen tres tablas visibles sin alterar el diagrama', async () => {
    const app = await applicationHarness( 528, null, {width: 735} );

    await app.click({action: 'new'});
    await app.click({mode: 'chen'});

    for (let index = 0; index < 3; index += 1) {
        await app.click({action: 'entity'});
        }

    await app.flushTimers();
    const original = JSON.parse( app.saved() );

    assert.equal( original.conceptual.entities.length, 3 );

    for (const mode of ['relational', 'tables']) {
        await app.click({mode});
        await app.flushTimers();
        const model = JSON.parse( app.saved() );

        assert.equal( model.display.mode, mode );
        assert.equal( model.tables.length, 3 );
        assertVisibleTables( app, model );

        await app.click({mode: 'chen'});
        await app.flushTimers();
        assert.deepEqual( JSON.parse( app.saved() ).presentation.chen, original.presentation.chen );
        }
    } );

test( 'Al mover la primera tabla de una pila recuperada las demás conservan su sitio', async () => {
    let model = emptyDocument( 'course' );

    for (const name of ['A', 'B', 'C']) {
        model = addConceptualEntity( model, {name}, {x: 20, y: 20} );
        }

    const app = await applicationHarness( 528, JSON.stringify( model ) );
    const [first, ...others] = diagramScene( model ).nodes;
    const position = node => ({id: node.ref.id, x: node.x, y: node.y});
    const target = {x: 300, y: 750};

    assert.ok( others.every( node => node.x !== first.x || node.y !== first.y ) );
    app.pointer( 'pointerdown', first.ref, first );
    app.pointer( 'pointermove', first.ref, target );
    app.pointer( 'pointerup', first.ref, target );
    await app.flushTimers();

    const [moved, ...rest] = diagramScene( JSON.parse( app.saved() ) ).nodes;

    assert.notEqual( moved.y, first.y );
    assert.deepEqual( rest.map( position ), others.map( position ) );
    } );

for (const viewportWidth of [963, 1280]) {
    test( `Tres altas visibles y conector por IDs a ${viewportWidth}px`, async () => {
        const left = viewportWidth <= 1100 ? 215 : 247;
        const rectangle = {left, top: 200, width: viewportWidth - left - 13, height: 528};
        const app = await applicationHarness( rectangle.height, null, rectangle );

        await app.click({action: 'new'});

        for (let index = 0; index < 3; index += 1) {
            await app.click({action: 'entity'});
            }

        await app.flushTimers();
        const created = JSON.parse( app.saved() );
        const {visible, zoom} = assertVisibleTables( app, created );

        assert.equal( zoom, 1, 'Crear conserva tipos a escala legible.' );

        await app.click({action: 'relationship'});

        for (const table of created.tables.slice( 0, 2 )) {
            const card = visible.find( item => item.node.ref.id === table.id );
            const clientX = rectangle.left + (card.left + card.right) / 2;
            const clientY = rectangle.top + card.top + 16;
            const hits = visible.filter(
                    item => clientX >= rectangle.left + item.left
                        && clientX <= rectangle.left + item.right
                        && clientY >= rectangle.top + item.top
                        && clientY <= rectangle.top + item.bottom
                    );

            assert.equal( hits.length, 1, 'Cada punto debe seleccionar una única tarjeta.' );
            assert.equal( hits[0].node.ref.id, table.id );
            app.listeners.get( '#canvas:pointerdown' )({
                button: 0, clientX, clientY, pointerId: 1,
                preventDefault() {},
                target: {
                    closest: selector => selector === '[data-diagram-kind]'
                        ? {dataset: {diagramKind: 'table', diagramId: hits[0].node.ref.id}}
                        : selector === '[data-table-id]'
                            ? {dataset: {tableId: hits[0].node.ref.id}}
                            : null
                    }
                });
            }

        await app.flushTimers();
        const connected = JSON.parse( app.saved() );
        const relation = connected.relationships[0];

        assert.equal( relation.parentId, created.tables[0].id );
        assert.equal( relation.childId, created.tables[1].id );
        assert.notEqual( relation.parentId, relation.childId );

        await app.click({action: 'fit'});
        const overview = app.element( '#viewport' ).attributes.transform;

        await app.click({mode: 'chen'});
        await app.click({mode: 'relational'});
        await app.flushTimers();

        assert.equal( app.element( '#viewport' ).attributes.transform, overview );
        assert.deepEqual(
                JSON.parse( app.saved() ).tables.map( table => ({id: table.id, x: table.x, y: table.y}) ),
                connected.tables.map( table => ({id: table.id, x: table.x, y: table.y}) )
                );
        } );
    }

test( 'Al recuperar el legado se enfoca la primera tarjeta a escala 100%', async () => {
    const initial = exampleDocument();
    const app = await applicationHarness( 528, JSON.stringify( initial ), {width: 735, left: 215} );
    const transform = app.element( '#viewport' ).attributes.transform.match(
            /translate\(([^,]+),([^\)]+)\) scale\(([^\)]+)\)/
            );
    const scene = diagramScene( initial );
    const first = scene.nodes[0];
    // The FK readings above Socio must stay visible below the floating ribbon:
    // the view starts at the content above the card, never more than 90 units up.
    const contentTop = scene.bounds.y + 36;
    const visibleTop = Math.max( contentTop, first.y - 90 );

    assert.ok( contentTop < first.y, 'el ejemplo tiene rótulos sobre la primera tarjeta' );
    assert.equal( Number( transform[3] ), 1 );
    assert.equal( Number( transform[1] ) + first.x, 20 );
    assert.equal( Number( transform[2] ) + visibleTop, 100 );
    assert.ok( Number( transform[2] ) + first.y <= 190 );
    } );


test( 'Sin práctica conserva exactamente la clave legacy, incluso con otros parámetros', async () => {
    const main = emptyDocument();

    main.name = 'Ejercicio principal';

    for (const search of [undefined, '', '?otra=opcion']) {
        const options = search === undefined ? {} : {search};
        const app = await applicationHarness( 500, JSON.stringify( main ), {}, options );

        assert.deepEqual( app.reads, ['databasic.document.v1'] );
        assert.equal( app.element( '#document-name' ).textContent, main.name );
        assert.doesNotMatch( app.element( '#save-status' ).textContent, /independiente/ );

        await app.click({action: 'entity'});
        await app.flushTimers();

        assert.deepEqual( app.writes, ['databasic.document.v1'] );
        assert.equal( app.store.size, 1 );
        }
    } );

test( 'Dos prácticas comparten almacén sin leer ni sobrescribir el ejercicio principal', async () => {
    const main = emptyDocument();

    main.name = 'Trabajo de Julio';
    const original = JSON.stringify( main );
    const store = new Map( [['databasic.document.v1', original]] );
    const firstOptions = {store, search: '?practica=revision-uno'};
    const secondOptions = {store, search: '?practica=revision-dos'};
    const first = await applicationHarness( 500, null, {}, firstOptions );
    const second = await applicationHarness( 500, null, {}, secondOptions );

    assert.deepEqual( first.reads, ['databasic.document.v1.practica.revision-uno'] );
    assert.deepEqual( second.reads, ['databasic.document.v1.practica.revision-dos'] );
    assert.notEqual( first.element( '#document-name' ).textContent, main.name );
    assert.notEqual( second.element( '#document-name' ).textContent, main.name );

    for (const app of [first, second]) {
        assert.match( app.element( '#save-status' ).textContent, /Práctica independiente/ );
        assert.doesNotMatch( app.element( '#save-status' ).textContent, /revision-uno|revision-dos/ );
        await app.click({action: 'new'});
        await app.click({action: 'entity'});
        }

    await second.click({action: 'entity'});
    await first.flushTimers();
    await second.flushTimers();

    assert.equal( store.get( 'databasic.document.v1' ), original );
    assert.deepEqual( first.writes, ['databasic.document.v1.practica.revision-uno'] );
    assert.deepEqual( second.writes, ['databasic.document.v1.practica.revision-dos'] );

    const firstReload = await applicationHarness( 500, null, {}, firstOptions );
    const secondReload = await applicationHarness( 500, null, {}, secondOptions );

    assert.equal( JSON.parse( firstReload.saved() ).tables.length, 1 );
    assert.equal( JSON.parse( secondReload.saved() ).tables.length, 2 );
    assert.match( firstReload.element( '#save-status' ).textContent, /recuperado/ );
    assert.match( secondReload.element( '#save-status' ).textContent, /recuperado/ );
    assert.equal( store.get( 'databasic.document.v1' ), original );
    } );

test( 'La biblioteca nueva y el trabajo de la práctica UMH se abren por separado', async () => {
    const legacy = addAssumption( exampleDocument(), {
        kind: 'enunciado',
        text: 'El catálogo ya está preparado. Antes de abrir al público, '
            + 'diseña el carné de socio y el préstamo de cada ejemplar. '
            + 'Conserva el historial cuando una persona vuelva a pedir la misma copia.'
        } );
    legacy.name = 'Biblioteca UMH antes de abrir';
    const key = 'databasic.document.v1.practica.biblioteca-umh-catalogo';
    const original = JSON.stringify( legacy );
    const store = new Map( [[key, original]] );

    const options = {store, search: '?practica=biblioteca'};
    const current = await applicationHarness( 500, null, {}, options );
    assert.equal( current.element( '#document-name' ).textContent, 'Biblioteca' );
    assert.match( current.element( '#diagram-mode-label' ).textContent, /Chen/ );
    await current.click({action: 'assignment'});
    const brief = current.element( '#dialog' ).innerHTML;
    assert.match( brief, /usuarios/i );
    assert.match( brief, /carné/i );
    assert.doesNotMatch( brief, /campus|UMH|préstamo/i );
    assert.deepEqual( current.writes, [] );

    await current.click({action: 'close-dialog'});
    await current.click({mode: 'tables'});
    await current.flushTimers();
    const resumed = await applicationHarness( 500, null, {}, options );
    assert.match( resumed.element( '#diagram-mode-label' ).textContent, /Tablas/ );

    const previous = await applicationHarness(
            500, null, {}, {store, search: '?practica=biblioteca-umh-catalogo'}
            );
    await previous.click({action: 'save'});
    const downloaded = await previous.downloads.at( -1 ).text();
    assert.deepEqual( JSON.parse( downloaded ), legacy );
    assert.deepEqual( previous.writes, [] );
    assert.equal( store.get( key ), original );
    } );

test( 'Una práctica inválida no cae sobre la clave principal', async () => {
    const original = JSON.stringify( emptyDocument() );
    const store = new Map( [['databasic.document.v1', original]] );

    for (const search of ['?practica=', '?practica=../principal', `?practica=${'x'.repeat( 65 )}`]) {
        const app = await applicationHarness( 500, null, {}, {store, search} );

        await app.click({action: 'entity'});
        await app.flushTimers();

        assert.deepEqual( app.reads, [] );
        assert.deepEqual( app.writes, [] );
        assert.match( app.element( '#save-status' ).textContent, /Práctica independiente/ );
        assert.equal( store.size, 1 );
        assert.equal( store.get( 'databasic.document.v1' ), original );
        }
    } );


test( 'La recuperación inicial diferida conserva un JSON abierto manualmente', async () => {
    const old = exampleDocument();

    old.name = 'Guardado anterior';
    let resolveRead;
    const delayedRead = new Promise( resolve => { resolveRead = resolve; } );
    const app = await applicationHarness(
            500,
            null,
            {},
            {read: () => delayedRead}
            );
    const imported = addConceptualEntity( emptyDocument(), {name: 'Entidad importada'} );

    imported.name = 'Abierto desde archivo';
    const contents = JSON.stringify( imported );

    await app.listeners.get( '#open-file:change' )({target: {
        files: [{size: contents.length, text: async () => contents}],
        value: 'ejercicio.databasic.json'
        }});

    assert.equal( app.element( '#document-name' ).textContent, imported.name );
    assert.match( app.element( '#viewport' ).innerHTML, /Entidad importada/ );

    resolveRead( JSON.stringify( old ) );
    await delayedRead;

    for (let index = 0; index < 4; index += 1) {
        await Promise.resolve();
        }

    assert.match(
            app.element( '#save-status' ).textContent,
            /Ejercicio recuperado/,
            'La lectura diferida debe terminar antes de comprobar el documento activo.'
            );
    assert.equal( app.element( '#document-name' ).textContent, imported.name );
    assert.match( app.element( '#viewport' ).innerHTML, /Entidad importada/ );
    assert.doesNotMatch( app.element( '#viewport' ).innerHTML, /Socio/ );

    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ), imported );
    } );

test( 'Arrastrar una fila de columna mueve su tabla sin tocar sus columnas', async () => {
    const initial = exampleDocument();
    const table = initial.tables[0];
    const reference = {kind: 'column', id: table.columns[1].id, ownerId: table.id};
    const app = await applicationHarness( 528, JSON.stringify( initial ) );
    const start = {x: table.x + 100, y: table.y + 80};
    const target = {x: start.x + 300, y: start.y + 200};

    app.pointer( 'pointerdown', reference, start );
    app.pointer( 'pointermove', reference, target );
    app.pointer( 'pointerup', reference, target );
    await app.flushTimers();

    const moved = JSON.parse( app.saved() );

    assert.notDeepEqual( [moved.tables[0].x, moved.tables[0].y], [table.x, table.y] );
    assert.deepEqual( moved.tables[0].columns, table.columns );
    assert.deepEqual( moved.relationships, initial.relationships );
    assert.equal( app.writes.length, 1 );
    } );

test( 'Comprobar el modelo muestra cada aviso pendiente una sola vez', async () => {
    let initial = emptyDocument( 'course' );

    for (const name of ['Persona', 'Actividad']) {
        initial = addConceptualEntity( initial, {name} );
        }

    initial = addConceptualRelationship( initial, {
        name: 'Inscripcion',
        participations: initial.conceptual.entities.map(
                entity => ({entityId: entity.id, role: entity.name, min: 0, max: null})
                ),
        translation: null
        } );
    initial = setDiagramMode( initial, 'chen' );

    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({action: 'validate'});

    const html = app.element( '#dialog' ).innerHTML;

    assert.equal( (html.match( /pendiente de estrategia/g ) || []).length, 1 );
    } );

function cardinalityLabels( app ) {
    return diagramScene( JSON.parse( app.saved() ) ).edges
        .filter( edge => edge.kind === 'participation' )
        .map( edge => edge.labels.find(
                label => label.purpose === 'cardinality'
                )?.text ?? null );
    }

async function hotelRelationship( {weak = true} = {} ) {
    let model = setDiagramMode( emptyDocument( 'course' ), 'chen' );

    model = addConceptualEntity( model, {name: 'Hotel'} );
    model = addConceptualEntity( model, {name: 'Habitacion', weak} );
    const [hotel, room] = model.conceptual.entities;
    const app = await applicationHarness( 500, JSON.stringify( model ) );

    await app.click({action: 'conceptual-relationship'});
    app.submit({entity0: hotel.id, entity1: room.id});
    const link = await nameRelationshipAndRoles( app, 'Contiene', ['hotel', 'habitacion'] );
    const [owner, child] = link.participations;

    app.change( {participation: owner.id, field: 'max'}, '1', 'text' );
    app.change( {participation: child.id, field: 'min'}, '1', 'number' );
    app.change( {participation: owner.id, field: 'cardinalityLabel'}, '1', 'text' );
    app.change( {participation: child.id, field: 'cardinalityLabel'}, 'M', 'text' );
    await app.flushTimers();

    return app;
    }

test( 'La cardinalidad binaria ajusta el máximo opuesto y respeta los mínimos', async () => {
    const app = await hotelRelationship();
    const created = JSON.parse( app.saved() );
    const [hotel, room] = created.conceptual.relationships[0].participations;

    assert.equal( created.conceptual.relationships[0].name, 'Contiene' );
    assert.deepEqual( cardinalityLabels( app ), ['1', 'M'] );
    assert.deepEqual( [hotel.min, hotel.max], [0, null] );
    assert.deepEqual( [room.min, room.max], [1, 1] );

    app.change( {participation: hotel.id, field: 'cardinalityLabel'}, 'N', 'text' );
    await app.flushTimers();
    const changed = JSON.parse( app.saved() ).conceptual.relationships[0];

    assert.equal( changed.participations[1].max, null );
    assert.deepEqual( cardinalityLabels( app ), ['N', 'M'] );

    app.change( {participation: hotel.id, field: 'max'}, '1', 'text' );
    await app.flushTimers();
    assert.deepEqual( cardinalityLabels( app ), ['N', '1'] );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.deepEqual( JSON.parse( app.saved() ).conceptual.relationships[0], changed );
    } );

test( 'El símbolo se escapa en el panel y el dibujo y se recupera al abrir', async () => {
    const app = await hotelRelationship();
    const relation = JSON.parse( app.saved() ).conceptual.relationships[0];
    const [hotel, room] = relation.participations;

    app.change( {participation: hotel.id, field: 'max'}, '10', 'text' );
    app.change( {participation: room.id, field: 'cardinalityLabel'}, '<', 'text' );
    await app.click({action: 'save'});
    const reopened = await applicationHarness( 500, await app.downloads.at( -1 ).text() );

    const restored = JSON.parse( reopened.saved() );
    const diamond = diagramScene( restored ).nodes.find( node => node.ref.id === relation.id );

    reopened.pointer( 'pointerdown', diamond.ref, diamond );
    reopened.pointer( 'pointerup', diamond.ref, diamond );
    assert.deepEqual( cardinalityLabels( reopened ), ['1', '<'] );
    assert.equal( restored.conceptual.relationships[0].participations[0].max, 10 );
    assert.match( reopened.element( '#properties-body' ).innerHTML, /value="&lt;"/ );
    assert.match( reopened.element( '#viewport' ).innerHTML, />&lt;<\/text>/ );
    } );

test( 'Cardinalidad permite poner y quitar el rombo doble sin materializar tablas', async () => {
    const app = await hotelRelationship();
    const created = JSON.parse( app.saved() );
    const viewport = app.element( '#viewport' );

    assert.match( app.element( '#properties-body' ).innerHTML, /data-field="identifying"/ );
    assert.match( viewport.innerHTML, /chen-relation[^>]*data-identifying="false"/ );

    for (const enabled of [true, false]) {
        app.change( {field: 'identifying'}, enabled, 'checkbox' );
        await app.flushTimers();
        const saved = JSON.parse( app.saved() );
        const [hotel, room] = saved.conceptual.entities;
        const link = saved.conceptual.relationships[0];

        assert.ok( viewport.innerHTML.includes( `data-identifying="${enabled}"` ) );
        assert.equal( room.translation?.relationshipId === link.id, enabled );
        if (enabled) {
            assert.equal( room.ownerEntityId, hotel.id );
            }

        assert.equal( link.translation, null );
        assert.deepEqual( saved.tables, created.tables );
        assert.deepEqual( saved.relationships, created.relationships );
        }
    } );

test( 'Se puede dibujar un rombo doble pendiente sin inventar una entidad débil', async () => {
    const app = await hotelRelationship( {weak: false} );

    app.change( {field: 'identifying'}, true, 'checkbox' );
    await app.flushTimers();
    const saved = JSON.parse( app.saved() );
    const reopened = await applicationHarness( 500, app.saved() );

    assert.match(
            reopened.element( '#viewport' ).innerHTML,
            /chen-relation[^>]*data-identifying="true"/
            );
    assert.ok( saved.conceptual.entities.every( entity => !entity.weak ) );
    assert.equal( saved.relationships.length, 0 );
    } );

test( 'Una ternaria conserva la cardinalidad por combinación al crearla y editarla', async () => {
    let initial = emptyDocument( 'course' );

    for (const name of ['Tecnico', 'Equipo', 'Proyecto']) {
        initial = addConceptualEntity( initial, {name} );
        }

    initial = setDiagramMode( initial, 'chen' );

    const [first, second, third] = initial.conceptual.entities.map( entity => entity.id );
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({action: 'conceptual-relationship'});
    app.submit({entity0: first, entity1: second, entity2: third});
    const relation = await nameRelationshipAndRoles(
            app,
            'UsoMensual',
            ['operador', 'recurso', 'contexto']
            );
    const [operator, resource, context] = relation.participations;
    const target = {participation: resource.id, field: 'cardinalityLabel'};

    app.change( {participation: resource.id, field: 'min'}, '1', 'number' );
    app.change( {participation: context.id, field: 'max'}, '1', 'text' );
    app.change( {participation: operator.id, field: 'cardinalityLabel'}, '1', 'text' );
    app.change( target, 'Ω', 'text' );
    await app.flushTimers();

    const roles = JSON.parse( app.saved() ).conceptual.relationships[0].participations;

    assert.deepEqual( roles.map( part => part.cardinality ), ['one', 'many', null] );
    assert.deepEqual( roles.map( part => part.max ), [null, null, 1] );
    assert.deepEqual( cardinalityLabels( app ), ['1', 'Ω', null] );

    app.change( target, '1', 'text' );
    await app.flushTimers();
    assert.deepEqual( cardinalityLabels( app ), ['1', '1', null] );

    app.change( target, '', 'text' );
    await app.flushTimers();
    assert.deepEqual( cardinalityLabels( app ), ['1', null, null] );
    } );

test( 'La guía y el paquete explican el ejercicio con los términos de DataBasic', async () => {
    const app = await applicationHarness( 500 );

    await app.click({action: 'help'});
    const guide = app.element( '#dialog' ).innerHTML;

    assert.match( guide, /Integridad referencial y cascadas/ );
    assert.match( guide, /NOT NULL aparece como <strong>Requerido/ );
    assert.match( guide, /Archivo → Entrega/ );
    assert.match( guide, /SQLite/ );
    assert.match( guide, /Licencias y avisos/ );
    assert.doesNotMatch( guide, /\b(Access|Visio|Microsoft|Office)\b/i );

    await app.click({action: 'close-dialog'});
    await app.click({action: 'delivery'});
    const delivery = app.element( '#dialog' ).innerHTML;

    assert.match( delivery, /LEEME\.txt/ );
    assert.match( delivery, /\.accdb/ );
    assert.doesNotMatch( delivery, /\bAccess\b/i );
    } );

test( 'El diálogo y la memoria muestran el apartado de Access solo si hay avisos', async () => {
    for (const needsReview of [false, true]) {
        const model = exampleDocument();
        if (needsReview) {
            model.tables[0].columns[0].domain = {
                minimum: null,
                maximum: null,
                values: [],
                check: 'id_socio > 0'
                };
            }

        const app = await applicationHarness( 500, JSON.stringify( model ) );
        await app.click({action: 'access'});
        const dialog = app.element( '#dialog' ).innerHTML;

        await app.click({action: 'close-dialog'});
        await app.click({action: 'report-markdown'});
        const report = await app.downloads.at( -1 ).text();

        for (const text of [dialog, report]) {
            assert.equal( text.includes( 'Avisos de compatibilidad con Microsoft Access' ), needsReview );
            assert.equal( text.includes( 'Socio: la regla de validación de tabla se copia del CHECK' ), needsReview );
            assert.doesNotMatch( text, /equivalente directo en Access/ );
            }
        }
    } );

test( 'El diálogo de supuesto guarda, edita y elimina; la memoria se descarga', async () => {
    const initial = exampleDocument();
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({select: initial.tables[0].id});
    await app.click({action: 'assumption'});
    assert.match( app.element( '#dialog' ).innerHTML, /Nuevo supuesto/ );
    assert.match( app.element( '#dialog' ).innerHTML, new RegExp( `value="${initial.tables[0].id}"\\s+selected` ) );
    app.submit({kind: 'enunciado', text: 'Cada socio puede tener varios préstamos.', elementId: initial.tables[0].id});
    await app.flushTimers();

    let saved = JSON.parse( app.saved() );

    assert.equal( saved.assumptions.length, 1 );
    assert.equal( saved.assumptions[0].elementId, initial.tables[0].id );
    assert.match( app.element( '#properties-body' ).innerHTML, /Cada socio puede tener varios préstamos\./ );

    await app.click({action: 'assumption'});
    app.submit({kind: 'supuesto', text: '   ', elementId: ''}, /Escribe el texto/);
    await app.click({action: 'close-dialog'});

    await app.click({action: 'edit-assumption', assumptionId: saved.assumptions[0].id});
    assert.match( app.element( '#dialog' ).innerHTML, /Editar supuesto/ );
    app.submit({kind: 'perdida', text: 'Un socio puede no tener préstamos.', elementId: ''});
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    assert.deepEqual( [saved.assumptions[0].kind, saved.assumptions[0].elementId], ['perdida', null] );

    await app.click({action: 'assumptions'});
    assert.match( app.element( '#dialog' ).innerHTML, /Supuestos del diseño/ );
    assert.match( app.element( '#dialog' ).innerHTML, /Un socio puede no tener préstamos\./ );
    await app.click({action: 'close-dialog'});

    await app.click({action: 'report-html'});
    assert.match( app.element( 'download' ).download, /memoria\.html$/ );
    await app.click({action: 'report-markdown'});
    assert.match( app.element( 'download' ).download, /memoria\.md$/ );

    await app.click({action: 'vdx'});
    assert.match( app.element( 'download' ).download, /\.vdx$/ );
    assert.match( await app.downloads.at( -1 ).text(), /^<\?xml version="1\.0" encoding="utf-8"\?>\n<VisioDocument / );
    assert.match( await app.downloads.at( -1 ).text(), /Type="Group"/ );

    await app.click({action: 'access'});
    assert.match( app.element( '#dialog' ).innerHTML, /id="dialog-title">Exportar a Access</ );
    assert.match( app.element( '#dialog' ).innerHTML, /Módulo VBA con DAO/ );
    assert.match( app.element( '#dialog' ).innerHTML, /Script SQL \(\.sql\)/ );
    assert.match( app.element( '#dialog' ).innerHTML, /XML con esquema \(\.xml\)/ );
    await app.click({action: 'download-access-vba'});
    assert.match( app.element( 'download' ).download, /\.access\.bas$/ );
    assert.match( await app.downloads.at( -1 ).text(), /^Attribute VB_Name = "DataBasic_Esquema"/ );
    await app.click({action: 'download-access-sql'});
    assert.match( app.element( 'download' ).download, /\.access\.sql$/ );
    assert.match( await app.downloads.at( -1 ).text(), /CREATE TABLE \[Socio\]/ );
    await app.click({action: 'download-access-xml'});
    assert.match( await app.downloads.at( -1 ).text(), /urn:schemas-microsoft-com:officedata/ );
    await app.click({action: 'close-dialog'});

    await app.click({action: 'edit-assumption', assumptionId: saved.assumptions[0].id});
    app.submit({kind: 'perdida', text: 'Un socio puede no tener préstamos.', elementId: '', remove: 'on'});
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).assumptions.length, 0 );

    await app.click({action: 'undo'});
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).assumptions.length, 1 );
    } );

test( 'Elegir un tipo en la lista lo guarda y Otro… no guarda nada hasta escribirlo', async () => {
    const initial = exampleDocument();
    const column = initial.tables[0].columns[1];
    const app = await applicationHarness( 500, JSON.stringify( initial ) );

    await app.click({select: initial.tables[0].id});
    app.change({colId: column.id, field: 'type', typeSelect: ''}, 'CHAR(10)', 'select-one');
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).tables[0].columns[1].type, 'CHAR(10)' );

    const writes = app.writes.length;

    app.change({colId: column.id, field: 'type', typeSelect: ''}, '__otro__', 'select-one');
    await app.flushTimers();
    assert.equal( app.writes.length, writes, 'Otro… no es un tipo: no se guarda' );
    assert.equal( JSON.parse( app.saved() ).tables[0].columns[1].type, 'CHAR(10)' );

    app.change({colId: column.id, field: 'type'}, 'NUMBER(8,2)', 'text');
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).tables[0].columns[1].type, 'NUMBER(8,2)' );

    app.change({colId: column.id, field: 'type'}, 'INTEGER', 'text');
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).tables[0].columns[1].type, 'NUMBER(8,2)', 'el perfil del curso rechaza INTEGER' );
    assert.match( app.element( '#toast' ).textContent, /sólo admite VARCHAR, CHAR, NUMBER y DATE/ );
    } );
