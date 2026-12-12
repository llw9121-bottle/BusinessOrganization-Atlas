import { organizationModels, projectUnit, unitRole } from "../data/organization-models.js";
import { escapeHtml } from "../core/html.js";

const ROLE_COLORS = ["#b02a1e", "#1f5c8a", "#8a5a00"];
const EDGE_COLOR = "#535b65";
const GRID_COLOR = "#dbe0e6";
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.75;
const FIT_ASPECT = 11 / 8;

function cssColor(name, fallback) {
    if (typeof document === "undefined") return fallback;
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

export class OrganizationModelRenderer {
    constructor({ viewport, tools, roles, picker, caption }) {
        this.viewport = viewport;
        this.tools = tools;
        this.roles = roles;
        this.picker = picker;
        this.selected = null;
        this.hovered = null;
        this.caption = caption;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.modelGroup = null;
        this.nodeMeshes = [];
        this.modelKey = null;
        this.activeRole = null;
        this.zoom = 1;
        this.rotation = { x: 0, y: 0 };
        this.autoRotate = false;
        this.pointers = new Map();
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
            this.ray = new THREE.Raycaster();
            this.scene = new THREE.Scene();
            this.camera = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 100);
            this.camera.position.set(0, 13.5, 16);
            this.camera.lookAt(0, 1.5, 0);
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

    hit(event) {
        if (this.isFallback) return event.target.hasAttribute('data-unit') ? Number(event.target.dataset.unit) : null;
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ray.setFromCamera({
            x: 2 * (event.clientX - rect.left) / rect.width - 1,
            y: 1 - 2 * (event.clientY - rect.top) / rect.height
        }, this.camera);
        return this.ray.intersectObjects(this.nodeMeshes, false)[0]?.object.userData.index ?? null;
    }

    select(index) {
        this.selected = index;
        this.activeRole = this.hovered = null;
        this.updateRole();
    }

    preview(index) {
        if (this.hovered === index) return;
        this.hovered = index;
        this.renderer?.domElement.classList.toggle('over-unit', index !== null);
        this.updateRole();
    }

    bindControls() {
        this.picker.addEventListener('change', () => this.select(this.picker.value === '' ? null : Number(this.picker.value)));
        this.viewport.addEventListener('pointerleave', () => this.preview(null));
        this.viewport.addEventListener('click', event => {
            if (!this.isFallback) return;
            const index = this.hit(event);
            this.select(index === this.selected ? null : index);
        });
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
                this.selected = this.hovered = null;
                this.activeRole = this.activeRole === next ? null : next;
                this.updateRole();
            });
        });
        this.viewport.addEventListener("pointerdown", (event) => {
            if (this.isFallback || event.button !== 0 || this.pointers.size >= 2) return;
            this.tap = this.pointers.size ? null : event;
            this.preview(null);
            this.pointers.set(event.pointerId, event);
            this.viewport.setPointerCapture(event.pointerId);
            this.renderer.domElement.classList.add("is-dragging");
        });
        this.viewport.addEventListener("pointermove", (event) => {
            const previous = this.pointers.get(event.pointerId);
            if (!previous) {
                if (!this.pointers.size && event.pointerType !== 'touch' && !this.autoRotate) this.preview(this.hit(event));
                return;
            }
            if (this.tap) {
                if (Math.hypot(event.clientX - this.tap.clientX, event.clientY - this.tap.clientY) < 6) return;
                this.tap = null;
            }
            const dx = event.clientX - previous.clientX;
            const dy = event.clientY - previous.clientY;
            this.pointers.set(event.pointerId, event);
            if (this.pointers.size === 2) {
                const other = [...this.pointers.values()].find(point => point !== event);
                const distance = point => Math.hypot(point.clientX - other.clientX, point.clientY - other.clientY);
                if (distance(previous) > 1) this.setZoom(this.zoom * distance(event) / distance(previous));
                return;
            }
            // Native pan-y owns vertical touch drags; mouse and pen can also tilt.
            if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
            this.rotation.y += dx * .009;
            if (event.pointerType !== "touch") this.rotation.x = Math.max(-.72, Math.min(.45, this.rotation.x + dy * .006));
            this.applyRotation();
        });
        ["pointerup", "pointercancel", "lostpointercapture"].forEach((eventName) => this.viewport.addEventListener(eventName, (event) => {
            if (!this.pointers.delete(event.pointerId) || this.pointers.size) return;
            if (this.tap && eventName === 'pointerup' && Math.hypot(event.clientX - this.tap.clientX, event.clientY - this.tap.clientY) < 6) {
                const index = this.hit(event);
                this.select(index === this.selected ? null : index);
            }
            this.tap = null;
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
        if (this.camera) this.camera.zoom = this.zoom * Math.min(1, this.camera.right / 4 / FIT_ASPECT);
        this.camera?.updateProjectionMatrix();
        this.requestDraw();
    }

    resetView() {
        this.rotation = { x: 0, y: 0 };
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
        this.camera.right = 4 * width / height;
        this.camera.left = -this.camera.right;
        this.setZoom(this.zoom);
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

    unitName(i) {
        const role = unitRole(i);
        return this.content.roles[role] + (i ? ` ${role === 1 ? i : i - 3}` : '');
    }

    showUnit(i) {
        const model = organizationModels[this.modelKey];
        const manager = model.reporting.find(([,report]) => report === i)?.[0];
        const partners = model.edges.filter(edge => edge.includes(i)).map(([a,b]) => this.unitName(a === i ? b : a));
        const c = this.content;
        const fields = [
            [c.reports, manager === undefined ? c.independent : this.unitName(manager)],
            [c.partners, partners.join(' · ')],
            [c.risk, c.risks[unitRole(i)]]
        ];
        const title = document.createElement('strong');
        title.textContent = this.unitName(i);
        const list = document.createElement('dl');
        for (const [label, text] of fields) {
            const term = document.createElement('dt');
            const value = document.createElement('dd');
            term.textContent = label;
            value.textContent = text;
            list.append(term, value);
        }
        this.caption.replaceChildren(title, ` · ${c.description[unitRole(i)]}`, list);
    }

    updateRole() {
        const { roles, description, caption, fallbackCaption } = this.content;
        const unit = this.hovered ?? this.selected;
        const role = unit === null ? this.activeRole : unitRole(unit);
        this.picker.value = this.selected ?? '';
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            const index = Number(button.dataset.roleIndex);
            button.dataset.noTranslate = "";
            button.textContent = roles[index];
            button.setAttribute("aria-pressed", String(index === role));
            button.setAttribute("aria-controls", this.caption.id);
        });
        if (unit !== null) this.showUnit(unit);
        else this.caption.textContent = role === null ? caption : description[role];
        if (this.isFallback) this.caption.append(` · ${fallbackCaption}`);
        const opacity = i => role === null || i === unit ? 1 : unitRole(i) === role ? (unit === null ? 1 : .5) : .22;
        this.nodeMeshes.forEach((mesh, i) => {
            mesh.material.opacity = opacity(i);
            mesh.material.emissiveIntensity = i === unit ? .55 : .22;
        });
        this.viewport.querySelectorAll('[data-unit]').forEach((rect, i) => {
            rect.setAttribute('opacity', opacity(i));
            rect.setAttribute('stroke', i === unit ? '#16181d' : 'none');
            rect.setAttribute('stroke-width', '.08');
        });
        this.requestDraw();
    }

    renderFallback() {
        const { positions, edges, sizes } = organizationModels[this.modelKey];
        const points = positions.map(projectUnit);
        const links = edges.map(([a,b]) => `<line x1="${points[a][0]}" y1="${-points[a][1]}" x2="${points[b][0]}" y2="${-points[b][1]}"/>`);
        const nodes = points.map(([x,y], i) => {
            const role = unitRole(i);
            const [w,h,d] = sizes[role];
            const height = .8 * h + .6 * d;
            return `<rect data-unit="${i}" x="${x-w/2}" y="${-y-height/2}" width="${w}" height="${height}" fill="${ROLE_COLORS[role]}"/>`;
        });
        this.viewport.classList.add("is-fallback");
        this.viewport.innerHTML = `<svg viewBox="-5.5 -4 11 8" role="img" aria-label="${escapeHtml(this.content.label)}" data-no-translate>
            <g stroke="${EDGE_COLOR}" stroke-width=".055">${links.join("")}</g>${nodes.join("")}</svg>`;
        this.tools.hidden = true;
        this.updateRole();
    }

    render(modelKey, content) {
        if (!organizationModels[modelKey]) return;
        const changed = this.modelKey !== modelKey;
        this.content = content;
        this.modelKey = modelKey;
        if (changed) this.activeRole = this.selected = this.hovered = null;
        this.picker.replaceChildren(new Option(content.overview, ''),
            ...organizationModels[modelKey].positions.map((_, i) => new Option(this.unitName(i), i)));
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
        const material = color => new THREE.MeshStandardMaterial({
            color,
            roughness: .58,
            metalness: .08,
            transparent: true,
            emissive: color,
            emissiveIntensity: .22
        });
        const edgeMaterial = new THREE.LineBasicMaterial({ color: EDGE_COLOR, transparent: true, opacity: .76 });
        model.edges.forEach(([fromIndex, toIndex]) => {
            const points = [model.positions[fromIndex], model.positions[toIndex]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            this.modelGroup.add(new THREE.Line(geometry, edgeMaterial));
        });
        model.positions.forEach(([x, y, z], index) => {
            const role = unitRole(index);
            const [width, height, depth] = model.sizes[role];
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(ROLE_COLORS[role]));
            mesh.position.set(x, y, z);
            mesh.renderOrder = 1;
            mesh.userData.role = role;
            mesh.userData.index = index;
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
            if (this.autoRotate && !this.pointers.size) {
                this.rotation.y += .0035;
                this.applyRotation();
            }
            this.renderer.render(this.scene, this.camera);
        });
    }

    stopDrawing() {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.pointers.clear();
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
