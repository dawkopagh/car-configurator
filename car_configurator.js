/* __V3D_TEMPLATE__ - template-based file; delete this line to prevent this file from being updated */

'use strict';

window.addEventListener('load', e => {
    const params = v3d.AppUtils.getPageParams();
    createApp({
        containerId: 'v3d-container',
        fsButtonId: 'fullscreen-button',
        sceneURL: params.load || 'car_configurator.gltf',
    });
});

async function createApp({ containerId, fsButtonId = null, sceneURL }) {
    const preloader = new v3d.SimplePreloader({ container: containerId });
    const app = new v3d.App(containerId, {}, preloader);

    app.loadScene(sceneURL, () => {
        app.enableControls();
        app.run();
        runCode(app);
    });

    return { app };
}

/**
 * FUNKCJA EKSTRAKCJI DANYCH DLA ANTIGRAVITY
 */
function runCode(app) {
    // Initialize the configurator manager
    new CarConfigurator(app);
}