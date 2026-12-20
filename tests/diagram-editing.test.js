import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationHarness } from './support/application.js';
import { libraryDocument } from '../src/domain/library.js';
import { exampleDocument, setDiagramMode } from '../src/domain/model.js';
import { diagramScene } from '../src/ui/diagram.js';

function clickNode(
        app,
        node
        ) {
    const point = {
        x: node.x + node.width / 2,
        y: node.y + node.height / 2
        };

    app.pointer( 'pointerdown', node.ref, point );
    app.pointer( 'pointerup', node.ref, point );
    }

for (const [source, build] of [
        ['nativo', libraryDocument],
        ['proyectado', exampleDocument]
        ]) {
    test( `Doble clic cambia el nombre de cada tipo de nodo Chen ${source}`, async () => {
        const initial = setDiagramMode( build(), 'chen' );
        const app = await applicationHarness( 500, JSON.stringify( initial ) );
        const dialog = app.element( '#dialog' );

        for (const [key, name] of [
                ['entity', 'Persona'],
                ['attribute', 'codigo'],
                ['relation', 'Participa']
                ]) {
            const node = diagramScene( initial ).nodes.find( item => item[key] );

            clickNode( app, node );
            assert.equal( dialog.open, false );
            clickNode( app, node );
            assert.equal( dialog.open, true );
            assert.match( dialog.innerHTML, /id="dialog-title">Nombre</ );
            assert.equal( dialog.innerHTML.match( />\s*Nombre\b/g ).length, 1 );
            assert.match( dialog.innerHTML, /<input\b[^>]*aria-labelledby="dialog-title"/ );
            assert.ok( dialog.innerHTML.includes( `value="${node[key].name}"` ) );
            app.submit({name: `  ${name}  `});
            await app.flushTimers();

            const saved = JSON.parse( app.saved() );
            const renamed = diagramScene( saved ).nodes.find(
                    item => item.ref.id === node.ref.id
                    );

            assert.equal( renamed[key].name, name );
            assert.equal( dialog.open, false );
            await app.click({action: 'undo'});
            await app.flushTimers();
            assert.deepEqual( JSON.parse( app.saved() ), initial );
            }
        } );
    }

test( 'Arrastrar, cancelar o rechazar un nombre en blanco deja el nombre intacto', async () => {
    const initial = setDiagramMode( exampleDocument(), 'chen' );
    const app = await applicationHarness( 500, JSON.stringify( initial ) );
    const node = diagramScene( initial ).nodes[0];
    const dialog = app.element( '#dialog' );
    const end = {x: 1500, y: 1200};

    clickNode( app, node );
    app.pointer( 'pointerdown', node.ref, node );
    app.pointer( 'pointermove', node.ref, end );
    app.pointer( 'pointerup', node.ref, end );
    assert.equal( dialog.open, false );
    await app.flushTimers();
    const moved = app.saved();

    clickNode( app, node );
    assert.equal( dialog.open, false );
    clickNode( app, node );
    app.submit( {name: '   '}, /Escribe un nombre/ );
    assert.equal( dialog.open, true );
    await app.click({action: 'close-dialog'});
    await app.flushTimers();
    assert.equal( app.saved(), moved );
    } );

test( 'En Relacional el doble clic sigue abriendo Columnas', async () => {
    const initial = setDiagramMode( exampleDocument(), 'relational' );
    const app = await applicationHarness( 500, JSON.stringify( initial ) );
    const node = diagramScene( initial ).nodes[0];

    clickNode( app, node );
    clickNode( app, node );
    assert.equal( app.element( '#dialog' ).open, false );
    assert.match( app.element( '#properties-body' ).innerHTML, /data-column-row/ );
    } );
