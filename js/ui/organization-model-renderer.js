import * as THREE from "../../assets/vendor/three/three.module.min.js";
import { organizationModels, unitRole } from "../data/organization-models.js";
import { structureSvg } from "../core/html.js";

const ROLE_COLORS = ["#b02a1e", "#1f5c8a", "#8a5a00"];
const EDGE_COLOR = "#8d98a6";
const GRID_COLOR = "#dbe0e6";
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.75;

function cssColor(name, fallback) {
    if (typeof document === "undefined") return fallback;
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

function canUseWebGL() {
    if (new URLSearchParams(location.search).get("fallback") === "1") return false;
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
}

function setMaterialState(mesh, activeRole) {
    const role = mesh.userData.role;
    const isActive = activeRole === null || activeRole === role;
    mesh.material.opacity = isActive ? 1 : .22;
    mesh.material.emissiveIntensity = isActive ? .22 : 0;
}

export class OrganizationModelRenderer {
    constructor({ viewport, tools, roles, caption }) {
        this.viewport = viewport;
        this.tools = tools;
        this.roles = roles;
        this.caption = caption;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.modelGroup = null;
        this.nodeMeshes = [];
        this.modelKey = null;
        this.activeRole = null;
        this.zoom = 1;
        this.rotation = { x: -.12, y: .5 };
        this.autoRotate = false;
        this.drag = null;
        this.raf = 0;
        this.resizeObserver = null;
        this.isFallback = !canUseWebGL();

        this.bindControls();
        if (!this.isFallback) this.initThree();
    }

    initThree() {
        try {
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(28, 1, .1, 100);
            this.camera.position.set(10.8, 8.1, 13.6);
            this.camera.lookAt(0, 1.35, 0);
            this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
            this.viewport.replaceChildren(this.renderer.domElement);
            this.renderer.domElement.className = "model-canvas";
            this.renderer.domElement.setAttribute("role", "img");
            this.renderer.domElement.setAttribute("aria-label", "Interactive organization model");

            const ambient = new THREE.HemisphereLight(0xffffff, 0xdbe0e6, 2.2);
            const key = new THREE.DirectionalLight(0xffffff, 2.8);
            key.position.set(5, 10, 7);
            this.scene.add(ambient, key);
            const grid = new THREE.GridHelper(18, 18, cssColor("--line-strong", GRID_COLOR), cssColor("--line", GRID_COLOR));
            grid.position.y = -.03;
            grid.material.transparent = true;
            grid.material.opacity = .48;
            this.scene.add(grid);
            this.modelGroup = new THREE.Group();
            this.scene.add(this.modelGroup);
            this.tools.hidden = false;
            this.roles.hidden = false;
            this.resizeObserver = new ResizeObserver(() => this.resize());
            this.resizeObserver.observe(this.viewport);
            this.resize();
            this.animate();
        } catch (error) {
            this.isFallback = true;
            this.renderer = null;
            this.tools.hidden = true;
            this.roles.hidden = true;
        }
    }

    bindControls() {
        this.tools.querySelector("#model-rotate")?.addEventListener("click", () => {
            this.autoRotate = !this.autoRotate;
            const button = this.tools.querySelector("#model-rotate");
            button.setAttribute("aria-pressed", String(this.autoRotate));
            this.tools.classList.toggle("is-rotating", this.autoRotate);
        });
        this.tools.querySelector("#model-in")?.addEventListener("click", () => this.setZoom(this.zoom + .12));
        this.tools.querySelector("#model-out")?.addEventListener("click", () => this.setZoom(this.zoom - .12));
        this.tools.querySelector("#model-reset")?.addEventListener("click", () => this.resetView());
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            button.addEventListener("click", () => {
                const next = Number(button.dataset.roleIndex);
                this.activeRole = this.activeRole === next ? null : next;
                this.roles.querySelectorAll("[data-role-index]").forEach((roleButton) => {
                    roleButton.setAttribute("aria-pressed", String(this.activeRole === Number(roleButton.dataset.roleIndex)));
                });
                this.nodeMeshes.forEach((mesh) => setMaterialState(mesh, this.activeRole));
            });
        });
        this.viewport.addEventListener("pointerdown", (event) => {
            if (this.isFallback || event.button !== 0) return;
            this.drag = { x: event.clientX, y: event.clientY };
            this.viewport.setPointerCapture(event.pointerId);
            this.renderer.domElement.classList.add("is-dragging");
        });
        this.viewport.addEventListener("pointermove", (event) => {
            if (!this.drag) return;
            this.rotation.y += (event.clientX - this.drag.x) * .009;
            this.rotation.x = Math.max(-.72, Math.min(.45, this.rotation.x + (event.clientY - this.drag.y) * .006));
            this.drag = { x: event.clientX, y: event.clientY };
            this.applyRotation();
        });
        ["pointerup", "pointercancel"].forEach((eventName) => this.viewport.addEventListener(eventName, () => {
            this.drag = null;
            this.renderer?.domElement.classList.remove("is-dragging");
        }));
        this.viewport.addEventListener("wheel", (event) => {
            if (this.isFallback) return;
            event.preventDefault();
            this.setZoom(this.zoom + (event.deltaY < 0 ? .08 : -.08));
        }, { passive: false });
    }

    setZoom(value) {
        this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
        if (this.camera) this.camera.zoom = this.zoom;
        this.camera?.updateProjectionMatrix();
    }

    resetView() {
        this.rotation = { x: -.12, y: .5 };
        this.setZoom(1);
        this.autoRotate = false;
        const button = this.tools.querySelector("#model-rotate");
        button?.setAttribute("aria-pressed", "false");
        this.tools.classList.remove("is-rotating");
        this.applyRotation();
    }

    applyRotation() {
        if (!this.modelGroup) return;
        this.modelGroup.rotation.set(this.rotation.x, this.rotation.y, 0);
    }

    resize() {
        if (!this.renderer || !this.camera) return;
        const width = Math.max(1, this.viewport.clientWidth);
        const height = Math.max(1, this.viewport.clientHeight);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    clearModel() {
        if (!this.modelGroup) return;
        while (this.modelGroup.children.length) {
            const child = this.modelGroup.children.pop();
            child.traverse((object) => {
                object.geometry?.dispose();
                if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
                else object.material?.dispose();
            });
        }
        this.nodeMeshes = [];
    }

    renderFallback(modelKey, label, diagramKey, caption, fallbackCaption, roles, description) {
        this.viewport.classList.add("is-fallback");
        this.viewport.replaceChildren();
        this.viewport.insertAdjacentHTML("afterbegin", structureSvg(diagramKey, label));
        this.tools.hidden = true;
        this.roles.hidden = true;
        this.roles.querySelectorAll("[data-role-index]").forEach((button, index) => {
            button.textContent = roles[index] || "";
            button.setAttribute("aria-label", `${button.textContent}: ${description[index] || ""}`);
        });
        this.caption.textContent = `${caption} ${fallbackCaption}`;
        this.caption.dataset.noTranslate = "";
        this.modelKey = modelKey;
    }

    render(modelKey, { label, diagramKey, roles, description, caption, fallbackCaption }) {
        if (!organizationModels[modelKey]) return;
        if (this.isFallback || !this.renderer) {
            this.renderFallback(modelKey, label, diagramKey, caption, fallbackCaption, roles, description);
            return;
        }
        const model = organizationModels[modelKey];
        this.viewport.classList.remove("is-fallback");
        this.clearModel();
        this.modelKey = modelKey;
        this.activeRole = null;
        this.resetView();
        this.roles.hidden = false;
        this.roles.querySelectorAll("[data-role-index]").forEach((button, index) => {
            button.textContent = roles[index] || model.roles[index];
            button.setAttribute("aria-label", `${button.textContent}: ${description[index] || model.descriptions[index]}`);
            button.setAttribute("aria-pressed", "false");
        });
        this.caption.textContent = caption || model.descriptions[0];
        const nodeMaterials = ROLE_COLORS.map((color) => new THREE.MeshStandardMaterial({
            color,
            roughness: .58,
            metalness: .08,
            transparent: true,
            emissive: color,
            emissiveIntensity: .22
        }));
        const edgeMaterial = new THREE.LineBasicMaterial({ color: EDGE_COLOR, transparent: true, opacity: .76 });
        model.edges.forEach(([fromIndex, toIndex]) => {
            const points = [model.positions[fromIndex], model.positions[toIndex]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            this.modelGroup.add(new THREE.Line(geometry, edgeMaterial));
        });
        model.positions.forEach(([x, y, z], index) => {
            const role = unitRole(index);
            const [width, height, depth] = model.sizes[role];
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), nodeMaterials[role]);
            mesh.position.set(x, y, z);
            mesh.userData.role = role;
            this.nodeMeshes.push(mesh);
            this.modelGroup.add(mesh);
        });
        this.applyRotation();
    }

    animate() {
        if (!this.renderer) return;
        if (this.autoRotate && !this.drag) {
            this.rotation.y += .0035;
            this.applyRotation();
        }
        this.renderer.render(this.scene, this.camera);
        this.raf = requestAnimationFrame(() => this.animate());
    }

    dispose() {
        cancelAnimationFrame(this.raf);
        this.resizeObserver?.disconnect();
        this.clearModel();
        this.renderer?.dispose();
    }
}
