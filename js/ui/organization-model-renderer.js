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
        this.isFallback = true;
        this.section = viewport.closest(".view");
        this.onVisibility = () => {
            if (this.visible) this.resize();
            else this.stopDrawing();
        };

        this.bindControls();
        if (new URLSearchParams(location.search).get("fallback") !== "1") this.initThree();
    }

    get visible() {
        return !document.hidden && !this.section.hidden;
    }

    async initThree() {
        try {
            const THREE = await import("../../assets/vendor/three/three.module.min.js");
            if (this.disposed) return;
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
            if (!context) return;
            this.three = THREE;
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(28, 1, .1, 100);
            this.camera.position.set(10.8, 8.1, 13.6);
            this.camera.lookAt(0, 1.35, 0);
            this.renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
            canvas.addEventListener("webglcontextlost", () => this.useFallback(), { once: true });
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setClearColor(0x000000, 0);
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
            this.viewport.replaceChildren(this.renderer.domElement);
            this.renderer.domElement.className = "model-canvas";
            this.renderer.domElement.setAttribute("role", "img");
            this.renderer.domElement.dataset.noTranslate = "";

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
            this.isFallback = false;
            this.render(this.modelKey, this.content);
            this.tools.hidden = false;
            document.addEventListener("visibilitychange", this.onVisibility);
            document.addEventListener("atlas:view-change", this.onVisibility);
            this.resizeObserver = new ResizeObserver(() => this.resize());
            this.resizeObserver.observe(this.viewport);
            this.resize();
        } catch {
            this.useFallback();
        }
    }

    useFallback() {
        this.dispose();
        this.isFallback = true;
        this.autoRotate = false;
        this.renderFallback();
    }

    bindControls() {
        this.tools.querySelector("#model-rotate")?.addEventListener("click", () => {
            this.autoRotate = !this.autoRotate;
            const button = this.tools.querySelector("#model-rotate");
            button.setAttribute("aria-pressed", String(this.autoRotate));
            this.tools.classList.toggle("is-rotating", this.autoRotate);
            this.requestDraw();
        });
        this.tools.querySelector("#model-in")?.addEventListener("click", () => this.setZoom(this.zoom + .12));
        this.tools.querySelector("#model-out")?.addEventListener("click", () => this.setZoom(this.zoom - .12));
        this.tools.querySelector("#model-reset")?.addEventListener("click", () => this.resetView());
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            button.addEventListener("click", () => {
                const next = Number(button.dataset.roleIndex);
                this.activeRole = this.activeRole === next ? null : next;
                this.updateRole();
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
            if (this.autoRotate) this.requestDraw();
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
        this.requestDraw();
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
        this.requestDraw();
    }

    resize() {
        if (!this.renderer || !this.visible) return;
        const width = Math.max(1, this.viewport.clientWidth);
        const height = Math.max(1, this.viewport.clientHeight);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.requestDraw();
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

    updateRole() {
        const { roles, description, caption, fallbackCaption } = this.content;
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            const index = Number(button.dataset.roleIndex);
            button.dataset.noTranslate = "";
            button.textContent = roles[index];
            button.setAttribute("aria-pressed", String(index === this.activeRole));
            button.setAttribute("aria-controls", this.caption.id);
        });
        const text = this.activeRole === null ? caption : `${roles[this.activeRole]}: ${description[this.activeRole]}`;
        this.caption.textContent = this.isFallback ? `${text} · ${fallbackCaption}` : text;
        this.nodeMeshes.forEach((mesh) => setMaterialState(mesh, this.activeRole));
        this.requestDraw();
    }

    renderFallback() {
        const { label, diagramKey } = this.content;
        this.viewport.classList.add("is-fallback");
        this.viewport.replaceChildren();
        this.viewport.insertAdjacentHTML("afterbegin", structureSvg(diagramKey, label));
        this.tools.hidden = true;
        this.updateRole();
    }

    render(modelKey, content) {
        if (!organizationModels[modelKey]) return;
        const changed = this.modelKey !== modelKey;
        this.content = content;
        this.modelKey = modelKey;
        if (changed) this.activeRole = null;
        this.roles.hidden = false;
        if (this.isFallback || !this.renderer) {
            this.renderFallback();
            return;
        }
        this.renderer.domElement.setAttribute("aria-label", content.canvasLabel);
        if (!changed && this.nodeMeshes.length) return this.updateRole();
        const THREE = this.three;
        const model = organizationModels[modelKey];
        this.viewport.classList.remove("is-fallback");
        this.clearModel();
        this.resetView();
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
        this.updateRole();
    }

    requestDraw() {
        if (!this.renderer || this.raf || !this.visible) return;
        this.raf = requestAnimationFrame(() => {
            this.raf = 0;
            if (!this.visible) return;
            if (this.autoRotate && !this.drag) {
                this.rotation.y += .0035;
                this.applyRotation();
            }
            this.renderer.render(this.scene, this.camera);
        });
    }

    stopDrawing() {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.drag = null;
        this.renderer?.domElement.classList.remove("is-dragging");
    }

    dispose() {
        this.disposed = true;
        this.stopDrawing();
        document.removeEventListener("visibilitychange", this.onVisibility);
        document.removeEventListener("atlas:view-change", this.onVisibility);
        this.resizeObserver?.disconnect();
        this.clearModel();
        this.renderer?.dispose();
        this.renderer = null;
        this.scene = null;
        this.modelGroup = null;
        this.camera = null;
    }
}
