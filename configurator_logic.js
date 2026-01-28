'use strict';

/**
 * Manages the logic for the Car Configurator UI and 3D scene interactions.
 */
class CarConfigurator {
    constructor(app) {
        this.app = app;

        // Define which materials belong to which configurable part
        this.PART_MATERIALS = {
            'leather': ['leather_int', 'leather_perforated', 'leather_seam', 'leather_all'],
            'rugs': ['rug_interior', 'rugs_all'],
            'plastic': ['bl_pl_M_int', 'plastic_all', 'plast_leather_all', 'pl_leather_int'],
            'carbon': ['carbon_int', 'carbon_all'],
            'belts': ['belts', 'belts_all'],
            'upholstery': ['upholstery', 'upholstery_all'],
            'monitors': ['monitor', 'monitors_seconds']
        };

        // Define which objects belong to which wheel set
        // Updated based on scene log: underscores replaced dots in export
        this.WHEEL_SETS = {
            'original': ['wheel_rim', 'AO_tire_main', 'discs', 'brakes_all'],
            'sport': ['texture_pbr_v128.004', 'texture_pbr_v128.005']
        };

        this.init();
    }

    init() {
        const ui = document.getElementById('configurator-ui');
        if (ui) ui.classList.remove('hidden');

        this.setupExterior();
        this.setupInterior();
        this.setupWheels();

        // Auto-center camera on the car body
        setTimeout(() => this.focusOnBody(), 100);

        this.setupLighting();

        console.log('Car Configurator Initialized');
    }

    setupLighting() {
        // Add code-based lighting to ensure the car is visible even if Blender lights fail
        console.log("Adding studio lighting...");

        // Soft white ambient light (fills shadows)
        const ambient = new v3d.AmbientLight(0xffffff, 0.6);
        this.app.scene.add(ambient);

        // Key light (Sun/Studio lamp) - creates highlights
        const dirLight = new v3d.DirectionalLight(0xffffff, 1.2);
        dirLight.position.set(10, 20, 10); // Top-right-front
        this.app.scene.add(dirLight);

        // Optional: Back light (Rim light)
        const backLight = new v3d.DirectionalLight(0xffffff, 0.5);
        backLight.position.set(-10, 5, -10);
        this.app.scene.add(backLight);
    }

    focusOnBody() {
        // Try to find the main car body object
        // 'body_all' was seen in logs, 'body_main' is the material name usually
        const target = this.app.scene.getObjectByName('body_all') || this.app.scene.getObjectByName('body_main');

        if (target) {
            const box = new v3d.Box3().setFromObject(target);
            const center = new v3d.Vector3();
            box.getCenter(center);

            // Force create controls if they don't exist
            if (!this.app.controls) {
                console.log("Controls missing, force-creating OrbitControls.");
                if (this.app.camera && this.app.renderer) {
                    this.app.controls = new v3d.OrbitControls(this.app.camera, this.app.renderer.domElement);
                }
            }

            if (this.app.controls && this.app.controls.target) {
                this.app.controls.target.copy(center);
                this.app.controls.update();
                console.log(`Camera focused on ${target.name} at`, center);
            } else {
                console.warn("Controls failed. Forcing camera.lookAt() as fallback.");
                if (this.app.camera) {
                    this.app.camera.lookAt(center);
                }
            }
        } else {
            console.warn("Could not find body object (body_all) to focus camera on.");
        }
    }

    setupWheels() {
        const wheelButtons = document.querySelectorAll('#wheel-options .option-btn');
        wheelButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const wheelId = e.target.dataset.wheel;
                this.changeWheelSet(wheelId);

                wheelButtons.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
    }

    changeWheelSet(selectedId) {
        // Log available objects first time to help user debug
        // console.log("DEBUG: Available objects in scene:", this.app.scene.children.map(c => c.name));

        for (const [id, objectNames] of Object.entries(this.WHEEL_SETS)) {
            const isVisible = (id === selectedId);

            // Nuclear Option: Traverse entire scene to catch duplicates or identical names
            this.app.scene.traverse((obj) => {
                if (objectNames.includes(obj.name)) {
                    obj.visible = isVisible;
                }
            });
        }
        console.log(`Switched wheels to: ${selectedId}`);
    }

    setupExterior() {
        const extButtons = document.querySelectorAll('#exterior-colors .color-btn');
        extButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const colorData = e.target.dataset.color.split(',').map(Number);
                // Exterior target is usually 'body_main'
                this.changePartColor(['body_main'], colorData[0], colorData[1], colorData[2]);

                extButtons.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
            });
        });
    }

    setupInterior() {
        for (const [partName, materials] of Object.entries(this.PART_MATERIALS)) {
            const container = document.querySelector(`.color-options[data-part="${partName}"]`);
            if (container) {
                const buttons = container.querySelectorAll('.color-btn');
                buttons.forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const colorData = e.target.dataset.color.split(',').map(Number);
                        this.changePartColor(materials, colorData[0], colorData[1], colorData[2]);

                        buttons.forEach(b => b.classList.remove('active'));
                        e.target.classList.add('active');
                    });
                });
            }
        }
    }

    /**
     * Updates the color of specified materials in the scene.
     * Automatically handles MeshNodeMaterial incompatibility by swapping to MeshStandardMaterial.
     */
    changePartColor(targetNames, r, g, b) {
        let count = 0;
        this.app.scene.traverse((obj) => {
            if (obj.isMesh && obj.material) {
                const isArray = Array.isArray(obj.material);
                const materials = isArray ? obj.material : [obj.material];
                let modified = false;

                for (let i = 0; i < materials.length; i++) {
                    let mat = materials[i];

                    // Check for exact match OR looser match for duplicate materials (e.g., 'body_main.001')
                    // We only do loose matching for key materials that are likely duplicated
                    let isMatch = targetNames.includes(mat.name);

                    if (!isMatch) {
                        // Check if it starts with any of the target names followed by a dot or underscore
                        // useful for body_main.001, leather.002, etc.
                        isMatch = targetNames.some(target =>
                            mat.name.startsWith(target + '.') || mat.name.startsWith(target + '_')
                        );
                    }

                    if (isMatch) {
                        // Handle Material Swaps (Node -> Standard)
                        if (mat.type === 'MeshNodeMaterial') {
                            const params = {
                                name: mat.name,
                                color: mat.color,
                                roughness: 0.5, // Default leather/plastic look
                                metalness: 0,
                                map: mat.map
                            };

                            // SPECIAL CASE: Monitors should be reflective (glossy screen)
                            if (targetNames.includes('monitor') || targetNames.includes('monitors_seconds')) {
                                params.roughness = 0.2;
                                params.metalness = 0.6; // Dark reflective glass look
                                params.emissive = new v3d.Color(r * 0.5, g * 0.5, b * 0.5); // Slight glow for screens
                            }

                            const newMat = new v3d.MeshStandardMaterial(params);
                            materials[i] = newMat;
                            mat = newMat;
                            modified = true;
                        }

                        mat.color.setRGB(r, g, b);
                        if (mat.emissive) mat.emissive.setRGB(r * 0.5, g * 0.5, b * 0.5);

                        count++;
                    }
                }

                if (modified) {
                    if (isArray) obj.material = materials;
                    else obj.material = materials[0];
                }
            }
        });
        console.log(`Updated color for [${targetNames.join(', ')}]: ${count} instances.`);
    }
}
