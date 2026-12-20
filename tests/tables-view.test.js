import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    exampleDocument,
    moveDiagramElement,
    setDiagramMode,
    updatePhysicalColumn,
    updatePhysicalRelationship,
    updateRelationship,
    validateDocument
    } from '../src/domain/model.js';
import { buildDiagramScene } from '../src/ui/scene.js';
import {
    accessTypeLabel,
    diagramContents
    } from '../src/ui/diagram.js';
import { renderProperties } from '../src/ui/properties.js';
import {
    initialLayout,
    paletteContents,
    ribbonContents
    } from '../src/ui/layout.js';
import { buildDesignReport } from '../src/io/report.js';
import { accessColumnDefinition } from '../src/domain/access.js';
import { applicationHarness } from './support/application.js';

function tablesState( model ) {
    return {
        model,
        selectedId: model.tables[0].id,
        selectedColumnId: model.tables[0].columns[0].id,
        category: 'fields',
        tab: 'database',
        propertiesShown: true,
        tool: 'pointer',
        past: [],
        future: [],
        clipboard: null
        };
    }

test( 'the Tablas view is a valid mode that shares the relational positions', () => {
    const model = setDiagramMode( exampleDocument(), 'tables' );

    assert.deepEqual( validateDocument( model ).filter( issue => issue.level === 'error' ), [] );

    const socio = model.tables[0];
    const moved = moveDiagramElement( model, socio.id, {x: 300, y: 400} );

    assert.deepEqual( [moved.tables[0].x, moved.tables[0].y], [300, 400] );
    assert.deepEqual(
            [setDiagramMode( moved, 'relational' ).tables[0].x, setDiagramMode( moved, 'relational' ).tables[0].y],
            [300, 400],
            'the relational view sees the same position'
            );

    const scene = buildDiagramScene( model );

    assert.equal( scene.mode, 'tables' );
    assert.equal( scene.nodes.length, model.tables.length );
    assert.equal( scene.edges.length, model.relationships.length );
    } );

test( 'the canvas draws tables with a key, field types and 1/∞ ends', () => {
    let model = setDiagramMode( exampleDocument(), 'tables' );

    model = updateRelationship( model, model.relationships[1].id, {cardinality: 'zero-one'} );

    const svg = diagramContents( model );

    assert.doesNotMatch( svg, /\bAccess\b/ );
    assert.equal( (svg.match( /class="entity access-entity/g ) || []).length, 3 );
    assert.equal( (svg.match( /<rect class="access-header"/g ) || []).length, 3 );
    assert.equal( (svg.match( /class="access-key"/g ) || []).length, 3, 'one key per primary key field' );
    assert.ok( svg.includes( 'Número (Entero largo)' ) );
    assert.ok( svg.includes( 'Texto corto (100)' ) );
    assert.equal( (svg.match( /data-marker="access-end"[^>]*class="access-end">∞</g ) || []).length, 1 );
    assert.equal( (svg.match( /data-marker="access-end"[^>]*class="access-end">1</g ) || []).length, 3 );
    assert.ok( !svg.includes( 'data-marker="child-dot"' ), 'no IDEF1X marks in the Tablas view' );
    assert.ok( svg.includes( 'data-diagram-kind="column"' ), 'fields stay selectable' );

    const relational = diagramContents( setDiagramMode( model, 'relational' ) );

    assert.ok( !relational.includes( '<rect class="access-header"' ) );
    assert.equal( accessTypeLabel( accessColumnDefinition( model, model.tables[0], model.tables[0].columns[1] ) ), 'Texto corto (100)' );
    } );

test( 'El texto emergente distingue integridad y cascadas en la dirección correcta', () => {
    let model = setDiagramMode( exampleDocument(), 'tables' );
    const id = model.relationships[0].id;

    assert.match(
            diagramContents( model ),
            /<title>Socio \(1\) → Prestamo \(∞\) · integridad referencial · borrado sin cascada<\/title>/
            );

    model = updateRelationship( model, id, {onDelete: 'CASCADE'} );
    assert.match(
            diagramContents( model ),
            /Socio \(1\) → Prestamo \(∞\) · integridad referencial · eliminación en cascada<\/title>/
            );

    model = updatePhysicalRelationship( model, id, {cascadeUpdate: true, cascadeDelete: false} );
    assert.match(
            diagramContents( model ),
            /Socio \(1\) → Prestamo \(∞\) · integridad referencial · actualización en cascada · borrado sin cascada<\/title>/
            );

    model = updatePhysicalRelationship( model, id, {enforce: false} );
    assert.match(
            diagramContents( model ),
            /Socio \(1\) → Prestamo \(∞\) · sin integridad referencial<\/title>/
            );

    const report = buildDesignReport( model );
    const physical = report.sections.find( section => section.heading === 'Diseño físico' );
    const summary = physical.blocks.at( -1 ).items.find( item => item.startsWith( 'Socio (1)' ) );

    assert.match( summary, /sin integridad referencial/ );
    assert.doesNotMatch( summary, /restringida|en cascada/ );
    } );

test( 'the Tablas properties pane labels fields, validation and relationship settings', () => {
    const model = setDiagramMode( exampleDocument(), 'tables' );
    const state = tablesState( model );
    const fields = renderProperties( model, state );

    assert.match( fields, /data-category="fields"[^>]*aria-pressed="true"[^>]*>Campos</ );
    assert.doesNotMatch( fields, /\bAccess\b/ );
    assert.match( fields, /Nombre del campo/ );
    assert.match( fields, /data-physical="column" data-col-id="[^"]+"\s+data-field="accessType"/ );
    assert.match( fields, /<option value="Autonumeración"/ );
    assert.match( fields, /<legend>Propiedades del campo id_socio<\/legend>/ );
    assert.match( fields, /data-field="validationRule"/ );
    assert.match( fields, /data-field="indexed" disabled/ );
    assert.match( fields, /derivado/ );
    assert.doesNotMatch( fields, /reset-physical/ );

    state.model = updatePhysicalColumn( model, state.selectedColumnId, {caption: 'Código'} );
    assert.match( renderProperties( state.model, state ), /ajustado/ );
    assert.match( renderProperties( state.model, state ), /data-action="reset-physical"\s+data-scope="column"/ );

    state.category = 'access-table';
    const validation = renderProperties( state.model, state );

    assert.match( validation, /data-category="access-table"[^>]*>Validación</ );
    assert.doesNotMatch( validation, /\bAccess\b/ );
    assert.match( validation, /Regla de validación de la tabla/ );
    assert.match( validation, /Clave principal: id_socio/ );

    state.selectedId = model.relationships[0].id;
    state.selectedColumnId = null;
    state.category = 'access-relationship';
    const relation = renderProperties( state.model, state );

    assert.match( relation, /data-category="access-relationship"[^>]*>Integridad y búsquedas</ );
    assert.doesNotMatch( relation, /\bAccess\b/ );
    assert.match( relation, /Aplicar integridad referencial/ );
    assert.match( relation, /Actualizar las claves ajenas en cascada/ );
    assert.match( relation, /Eliminar las filas dependientes en cascada/ );
    assert.match( relation, /desde\s+<strong>Socio<\/strong> hacia las filas de\s+<strong>Prestamo<\/strong>/ );
    assert.match( relation, /<legend>Campo de búsqueda<\/legend>/ );
    assert.doesNotMatch( relation, /Asistente para búsquedas/ );
    assert.match( relation, /data-field="cascadeDelete"/ );
    assert.match( relation, /Tipo de relación: Uno a varios/ );
    assert.match( relation, /Automática · nombre/ );
    assert.match( relation, /data-field="hideKey"/ );

    const relational = renderProperties( setDiagramMode( model, 'relational' ), {...tablesState( model ), category: 'columns'} );

    assert.doesNotMatch( relational, /data-category="fields"/ );
    } );

test( 'the layout offers four views and names Access as an export destination', () => {
    const model = exampleDocument();
    const html = initialLayout( tablesState( model ) );

    assert.match( html, /id="view-select"[\s\S]*Diagrama[\s\S]*Relacional[\s\S]*Tablas[\s\S]*Consultas/ );
    assert.match( paletteContents( {model: setDiagramMode( model, 'tables' )} ), /Campos y tipos de datos/ );
    assert.match( paletteContents( {model} ), /Tabla y columnas/ );

    for (const tab of ['file', 'table']) {
        const ribbon = ribbonContents( {...tablesState( model ), tab} );

        assert.match( ribbon, /data-action="access"[^]*?>Exportar a Access</ );
        }
    } );

test( 'the memo gets a physical design section and the Access warnings', () => {
    let model = exampleDocument();

    model = updateRelationship( model, model.relationships[0].id, {optional: true, onDelete: 'SET NULL'} );

    const report = buildDesignReport( model );
    const physical = report.sections.find( section => section.heading === 'Diseño físico' );
    const lost = report.sections.find( section => section.heading === 'Semántica perdida' );

    assert.ok( physical );
    assert.match( physical.blocks.at( -2 ).text, /^Relaciones e integridad referencial:?$/ );
    assert.deepEqual( physical.blocks[1].header, ['Campo', 'Tipo de datos', 'Tamaño', 'Requerido', 'Indexado', 'Regla de validación', 'Predeterminado'] );
    assert.deepEqual( physical.blocks[1].rows[0], ['id_socio (PK)', 'Número', 'Entero largo', 'Sí', 'Sí (Sin duplicados)', '—', '—'] );
    const expected = 'Socio (1) → Prestamo (∞) · integridad referencial · '
        + 'borrado sin cascada · campo de búsqueda que muestra nombre.';
    assert.ok( physical.blocks.at( -1 ).items.includes( expected ) );
    assert.ok( lost.blocks.some( block => block.kind === 'list' && block.items.some( item => item.includes( 'SET NULL' ) ) ) );
    } );

test( 'the application switches to the Tablas view, edits field properties and resets them', async () => {
    const app = await applicationHarness( 500 );

    await app.click({action: 'example'});
    await app.click({mode: 'tables'});
    await app.flushTimers();
    assert.equal( app.element( '#diagram-mode-label' ).textContent, 'Tablas' );
    assert.equal( app.element( '#explorer-heading' ).textContent, 'Tablas y consultas' );
    assert.doesNotMatch( app.element( '#stencil-tip' ).textContent, /\bAccess\b/ );

    let saved = JSON.parse( app.saved() );
    const libro = saved.tables.find( table => table.name === 'Libro' );

    await app.click({select: libro.id});
    assert.match( app.element( '#properties-body' ).innerHTML, /data-category="fields"[^>]*>Campos</ );

    app.change( {physical: 'column', colId: libro.columns[0].id, field: 'accessType'}, 'Autonumeración' );
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    assert.deepEqual( saved.physical.columns[libro.columns[0].id], {accessType: 'Autonumeración'} );
    assert.match( app.element( '#properties-body' ).innerHTML, /Restablecer lo derivado/ );

    app.change( {physical: 'column', colId: libro.columns[1].id, field: 'fieldSize'}, '80', 'number' );
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    assert.deepEqual( saved.physical.columns[libro.columns[1].id], {fieldSize: 80} );

    await app.click({action: 'reset-physical', scope: 'column', target: libro.columns[0].id});
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    assert.equal( saved.physical.columns[libro.columns[0].id], undefined );

    await app.click({select: saved.relationships[0].id});
    app.change( {physical: 'relationship', field: 'cascadeDelete'}, true, 'checkbox' );
    await app.flushTimers();
    saved = JSON.parse( app.saved() );
    assert.deepEqual( saved.physical.relationships[saved.relationships[0].id], {cascadeDelete: true} );

    await app.click({mode: 'relational'});
    assert.doesNotMatch( app.element( '#properties-body' ).innerHTML, /data-category="fields"/ );
    assert.match( app.element( '#diagram-mode-label' ).textContent, /Relacional/ );

    app.change( {view: ''}, 'chen' );
    await app.flushTimers();
    assert.equal( app.element( '#diagram-mode-label' ).textContent, 'Diagrama · entidad-relación (Chen)' );
    assert.equal( JSON.parse( app.saved() ).display.mode, 'chen' );

    app.change( {example: ''}, '__biblioteca__' );
    await app.flushTimers();
    assert.equal( JSON.parse( app.saved() ).name, 'Biblioteca' );
    } );
