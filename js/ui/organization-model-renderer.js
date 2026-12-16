import { organizationModels, projectUnit, unitRole } from "../data/organization-models.js";
import { escapeHtml } from "../core/html.js";
import { HumanAILens } from './human-ai.js';

export const ROLE_COLORS = ["#b02a1e", "#1f5c8a", "#8a5a00"];
const EDGE_COLOR = "#535b65";
const GRID_COLOR = "#dbe0e6";
const MIN_ZOOM = 0.72;
const MAX_ZOOM = 1.75;
const FIT_ASPECT = 11 / 8;
const MORPH_MS = 750;

function cssColor(name, fallback) {
    if (typeof document === "undefined") return fallback;
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

export class OrganizationModelRenderer {
    constructor({ viewport, tools, roles, picker, lenses, caption, onNavigate, onModeChange }) {
        this.onNavigate = onNavigate;
        this.onModeChange = onModeChange;
        this.viewport = viewport;
        this.tools = tools;
        this.roles = roles;
        this.picker = picker;
        this.lenses = lenses;
        this.lens = 'structure';
        this.selected = null;
        this.hovered = null;
        this.caption = caption;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.modelGroup = null;
        this.nodeMeshes = [];
        this.links = new Map();
        this.motion = matchMedia('(prefers-reduced-motion: reduce)');
        this.modelKey = null;
        this.activeRole = null;
        this.zoom = 1;
        this.rotation = { x: 0, y: 0 };
        this.autoRotate = false;
        this.pointers = new Map();
        this.raf = 0;
        this.resizeObserver = null;
        this.isFallback = true;
        this.onVisibility = () => {
            if (this.visible) this.resize();
            else this.stopDrawing();
        };

        if (this.picker) this.bindControls();
        this.bindNavigation();
        if (new URLSearchParams(location.search).get("fallback") !== "1") this.initThree();
    }

    get visible() {
        return !document.hidden && !this.viewport.closest('[hidden]');
    }

    async initThree() {
        try {
            const THREE = await import("../../assets/vendor/three/three.module.min.js");
            if (this.disposed) return;
            const canvas = document.createElement("canvas");
            const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
            if (!context) return this.useFallback();
            this.three = THREE;
            this.ray = new THREE.Raycaster();
            this.scene = new THREE.Scene();
            this.camera = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 100);
            this.camera.position.set(0, 13.5, 16);
            this.camera.lookAt(0, 1.5, 0);
            this.renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
            canvas.addEventListener("webglcontextlost", () => {
                if (!this.disposed) this.useFallback();
            }, { once: true });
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
            if (this.tools) this.tools.hidden = false;
            document.addEventListener("visibilitychange", this.onVisibility);
            document.addEventListener("atlas:view-change", this.onVisibility);
            this.resizeObserver = new ResizeObserver(() => this.resize());
            this.resizeObserver.observe(this.viewport);
            this.resize();
            this.onModeChange?.(true);
        } catch {
            this.useFallback();
        }
    }

    useFallback() {
        if (this.disposed) return;
        this.dispose();
        this.isFallback = true;
        this.autoRotate = false;
        this.renderFallback();
        this.onModeChange?.(false);
    }

    hit(event) {
        if (this.isFallback) return event.target.hasAttribute('data-unit') ? Number(event.target.dataset.unit) : null;
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.ray.setFromCamera({
            x: 2 * (event.clientX - rect.left) / rect.width - 1,
            y: 1 - 2 * (event.clientY - rect.top) / rect.height
        }, this.camera);
        const current = this.nodeMeshes.slice(0, organizationModels[this.modelKey].positions.length);
        return this.ray.intersectObjects(current, false)[0]?.object.userData.index ?? null;
    }

    select(index, port = null) {
        if (this.humanAI) this.humanAI.port = port;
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
        this.humanAI = new HumanAILens(this);
        const buttons = this.lenses.querySelectorAll('[data-lens]');
        buttons.forEach(button => button.addEventListener('click', () => {
            this.lens = button.dataset.lens;
            if (this.lens !== 'human-ai') this.humanAI.reset();
            buttons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
            this.updateRole();
        }));
        this.picker.addEventListener('change', () => this.select(this.picker.value === '' ? null : Number(this.picker.value)));
        this.viewport.addEventListener('pointerleave', () => this.preview(null));
        this.viewport.addEventListener('click', event => {
            if (!this.isFallback) return;
            const index = this.hit(event);
            this.select(index === this.selected ? null : index);
        });
        this.tools.querySelector('[data-model-action="rotate"]')?.addEventListener("click", () => {
            this.autoRotate = !this.autoRotate;
            const button = this.tools.querySelector('[data-model-action="rotate"]');
            button.setAttribute("aria-pressed", String(this.autoRotate));
            this.requestDraw();
        });
        this.tools.querySelector('[data-model-action="in"]')?.addEventListener("click", () => this.setZoom(this.zoom + .12));
        this.tools.querySelector('[data-model-action="out"]')?.addEventListener("click", () => this.setZoom(this.zoom - .12));
        this.tools.querySelector('[data-model-action="reset"]')?.addEventListener("click", () => this.resetView());
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            button.addEventListener("click", () => {
                const next = Number(button.dataset.roleIndex);
                this.humanAI.port = null;
                this.selected = this.hovered = null;
                this.activeRole = this.activeRole === next ? null : next;
                this.updateRole();
            });
        });
    }

    bindNavigation() {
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
                if (this.picker && !this.pointers.size && event.pointerType !== 'touch' && !this.autoRotate) this.preview(this.hit(event));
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
                if (distance(previous) > 1) this.navigate(this.zoom * distance(event) / distance(previous));
                return;
            }
            // Native pan-y owns vertical touch drags; mouse and pen can also tilt.
            if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
            this.rotation.y += dx * .009;
            if (event.pointerType !== "touch") this.rotation.x = Math.max(-.72, Math.min(.45, this.rotation.x + dy * .006));
            this.navigate(this.zoom);
        });
        ["pointerup", "pointercancel", "lostpointercapture"].forEach((eventName) => this.viewport.addEventListener(eventName, (event) => {
            if (!this.pointers.delete(event.pointerId) || this.pointers.size) return;
            if (this.picker && this.tap && eventName === 'pointerup' && Math.hypot(event.clientX - this.tap.clientX, event.clientY - this.tap.clientY) < 6) {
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
            this.navigate(this.zoom + (event.deltaY < 0 ? .08 : -.08));
        }, { passive: false });
    }

    navigate(zoom, rotation = this.rotation) {
        this.setView(zoom, rotation);
        this.onNavigate?.(this.zoom, this.rotation);
    }

    setView(zoom, rotation) {
        this.rotation = { ...rotation };
        this.setZoom(zoom);
        this.applyRotation();
    }

    setZoom(value) {
        this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
        if (this.camera) this.camera.zoom = this.zoom * Math.min(1, this.camera.right / 4 / FIT_ASPECT);
        this.camera?.updateProjectionMatrix();
        this.requestDraw();
    }

    captureInspection() {
        const { lens, selected, activeRole, zoom, autoRotate } = this;
        const { port, outage } = this.humanAI;
        const rotation = { ...this.rotation };
        return () => {
            Object.assign(this.humanAI, { port, outage });
            Object.assign(this, { lens, selected, activeRole, autoRotate, hovered: null });
            this.lenses.querySelectorAll('[data-lens]').forEach(button => {
                button.setAttribute('aria-pressed', String(button.dataset.lens === lens));
            });
            this.tools?.querySelector('[data-model-action="rotate"]')?.setAttribute('aria-pressed', String(autoRotate));
            this.setView(zoom, rotation);
            this.updateRole();
        };
    }

    resetInspection() {
        this.resetView();
        this.humanAI.reset();
        this.lens = 'structure';
        this.lenses.querySelectorAll('[data-lens]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.lens === this.lens));
        });
        this.select(null);
    }

    resetView() {
        this.rotation = { x: 0, y: 0 };
        this.setZoom(1);
        this.autoRotate = false;
        this.tools?.querySelector('[data-model-action="rotate"]')?.setAttribute("aria-pressed", "false");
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

    release(object) {
        this.modelGroup.remove(object);
        object.geometry.dispose();
        object.material.dispose();
    }

    unitName(i) {
        const role = unitRole(i);
        return this.content.roles[role] + (i ? ` ${role === 1 ? i : i - 3}` : '');
    }

    showUnit(i) {
        const model = organizationModels[this.modelKey];
        const manager = model.reporting.find(([,report]) => report === i)?.[0];
        const partners = [...model.edges, ...model.exchanges].filter(edge => edge.includes(i)).map(([a,b]) => this.unitName(a === i ? b : a));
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

    linkStyle(a, b, lens) {
        const model = organizationModels[this.modelKey];
        const matches = ([x,y]) => (x === a && y === b) || (x === b && y === a);
        const { delta, highlight } = this.content;
        if (delta) return delta.links.some(matches) ? [highlight, 1] : [EDGE_COLOR, .55];
        const report = model.reporting.some(matches);
        if (lens === 'human-ai') return [EDGE_COLOR, report ? .55 : 0];
        if (lens === 'collaboration') {
            return report ? [EDGE_COLOR, .42] : [ROLE_COLORS[1], 1];
        }
        if (model.exchanges.some(matches)) return [EDGE_COLOR, 0];
        if (lens === 'power') return [EDGE_COLOR, .28];
        return [EDGE_COLOR, !report && model.reporting.length ? .45 : .85];
    }

    updateInspector(unit, role) {
        this.humanAI.update(role, unit);
        const { roles, description, captions, fallbackCaption } = this.content;
        const model = organizationModels[this.modelKey];
        this.picker.value = this.selected ?? '';
        this.roles.querySelectorAll("[data-role-index]").forEach((button) => {
            const index = Number(button.dataset.roleIndex);
            button.dataset.noTranslate = "";
            button.textContent = roles[index];
            button.classList.toggle('has-authority', this.lens === 'power' && model.decisionRoles.includes(index));
            button.setAttribute("aria-pressed", String(index === role));
            button.setAttribute("aria-controls", this.caption.id);
        });
        if (unit !== null) this.showUnit(unit);
        else this.caption.textContent = role === null ? captions[this.lens] : description[role];
        if (role !== null && this.lens !== 'structure') this.caption.append(` ${captions[this.lens]}`);
        if (this.isFallback) this.caption.append(` · ${fallbackCaption}`);
        this.onInspect?.(this.modelKey, role, this.lens);
    }

    updateRole() {
        const unit = this.hovered ?? this.selected;
        const role = unit === null ? this.activeRole : unitRole(unit);
        if (this.picker) this.updateInspector(unit, role);
        this.paintRole(this.lens, unit, role);
    }

    paintRole(lens, unit, role) {
        const model = organizationModels[this.modelKey];
        const { delta, highlight } = this.content;
        const marked = i => delta && (delta.changed.includes(i) || delta.exclusive.includes(i));
        const opacity = i => {
            if (role === null && lens === 'human-ai' && !this.humanAI.flow.manual) {
                return this.humanAI.routes.some(route => route.unit === i && route.selected) ? 1 : .32;
            }
            if (role === null) return lens === 'power' && !decision(i) ? .25 : 1;
            if (i === unit || (unit === null && unitRole(i) === role)) return 1;
            if (decision(i)) return .68;
            return unitRole(i) === role ? .5 : .22;
        };
        const decision = i => lens === 'power' && model.decisionRoles.includes(unitRole(i));
        for (const link of this.links.values()) {
            const [color, strength] = this.linkStyle(link.a, link.b, lens);
            link.strength = strength;
            link.line.material.color.set(color);
            link.line.material.opacity = link.weight * strength;
            link.line.visible = strength > 0;
        }
        this.nodeMeshes.forEach((mesh, i) => {
            if (delta) {
                const color = marked(i) ? highlight : EDGE_COLOR;
                mesh.material.color.set(color);
                mesh.material.emissive.set(color);
            }
            mesh.material.opacity = opacity(i);
            mesh.material.emissiveIntensity = i === unit ? .55 : decision(i) ? .38 : .22;
        });
        this.viewport.querySelectorAll('line').forEach(line => {
            const [color, strength] = this.linkStyle(+line.dataset.a, +line.dataset.b, lens);
            line.toggleAttribute('data-changed', Boolean(delta && strength === 1));
            line.setAttribute('stroke', color);
            line.setAttribute('opacity', strength);
            line.setAttribute('stroke-width', strength === 1 ? '.085' : '.055');
        });
        this.viewport.querySelectorAll('[data-unit]').forEach((rect, i) => {
            if (delta) {
                rect.toggleAttribute('data-changed', marked(i));
                rect.setAttribute('fill', marked(i) ? highlight : EDGE_COLOR);
            }
            rect.setAttribute('opacity', opacity(i));
            rect.setAttribute('stroke', i === unit || decision(i) ? '#16181d' : 'none');
            rect.setAttribute('stroke-width', '.08');
        });
        this.requestDraw();
    }

    get exportLens() {
        // The interactive overlay can reference assignments excluded from a report.
        return this.lens === 'human-ai' ? 'structure' : this.lens;
    }

    capture() {
        if (this.lens === this.exportLens) return this.captureModel();
        try {
            this.paintRole(this.exportLens, null, null);
            return this.captureModel();
        } finally {
            const unit = this.hovered ?? this.selected;
            this.paintRole(this.lens, unit, unit === null ? this.activeRole : unitRole(unit));
        }
    }

    captureModel() {
        if (this.isFallback) return this.viewport.querySelector('svg:not(.ha-routes)').cloneNode(true);
        // Copy in the same frame: WebGL discards its drawing buffer after composition.
        if (this.morph) this.advance(1);
        this.renderer.render(this.scene, this.camera);
        const source = this.renderer.domElement;
        const image = document.createElement('canvas');
        image.width = source.width;
        image.height = source.height;
        image.getContext('2d').drawImage(source, 0, 0);
        return image;
    }

    renderFallback() {
        const { positions, edges, exchanges, sizes } = organizationModels[this.modelKey];
        const points = positions.map(projectUnit);
        const links = [...edges, ...exchanges].map(([a,b]) => `<line data-a="${a}" data-b="${b}" x1="${points[a][0]}" y1="${-points[a][1]}" x2="${points[b][0]}" y2="${-points[b][1]}"/>`);
        const nodes = points.map(([x,y], i) => {
            const role = unitRole(i);
            const [w,h,d] = sizes[role];
            const height = .8 * h + .6 * d;
            return `<rect data-unit="${i}" x="${x-w/2}" y="${-y-height/2}" width="${w}" height="${height}" fill="${ROLE_COLORS[role]}"/>`;
        });
        this.viewport.classList.add("is-fallback");
        this.viewport.innerHTML = `<svg viewBox="-5.5 -4 11 8" role="img" aria-label="${escapeHtml(this.content.label)}" data-no-translate>
            <g stroke="${EDGE_COLOR}" stroke-width=".055">${links.join("")}</g>${nodes.join("")}</svg>`;
        if (this.tools) this.tools.hidden = true;
        this.updateRole();
    }

    render(modelKey, content) {
        if (!organizationModels[modelKey]) return;
        const changed = this.modelKey !== modelKey;
        this.content = content;
        this.modelKey = modelKey;
        if (changed) this.humanAI?.reset();
        if (changed) this.activeRole = this.selected = this.hovered = null;
        this.picker?.replaceChildren(new Option(content.overview, ''),
            ...organizationModels[modelKey].positions.map((_, i) => new Option(this.unitName(i), i)));
        if (this.roles) this.roles.hidden = false;
        if (this.isFallback || !this.renderer) {
            this.renderFallback();
            return;
        }
        this.renderer.domElement.setAttribute("aria-label", content.canvasLabel);
        if (!changed && this.nodeMeshes.length) return this.updateRole();
        const THREE = this.three;
        const model = organizationModels[modelKey];
        this.viewport.classList.remove("is-fallback");
        if (!content.delta) this.resetView();
        else this.applyRotation();
        const animate = this.nodeMeshes.length && this.visible && !this.motion.matches;
        const material = color => new THREE.MeshStandardMaterial({
            color,
            roughness: .58,
            metalness: .08,
            transparent: true,
            emissive: color,
            emissiveIntensity: .22
        });
        model.positions.forEach(([x, y, z], index) => {
            if (this.nodeMeshes[index]) return;
            const role = unitRole(index);
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material(ROLE_COLORS[role]));
            mesh.scale.setScalar(0);
            mesh.position.set(x, y, z);
            mesh.renderOrder = 1;
            mesh.userData.role = role;
            mesh.userData.index = index;
            this.nodeMeshes.push(mesh);
            this.modelGroup.add(mesh);
        });
        // Snapshot live transforms, including units still leaving an interrupted transition.
        const units = this.nodeMeshes.map((mesh, i) => ({
            position: mesh.position.clone(), scale: mesh.scale.clone(),
            target: model.positions[i] ? new THREE.Vector3(...model.positions[i]) : mesh.position.clone(),
            size: model.positions[i] ? new THREE.Vector3(...model.sizes[unitRole(i)]) : new THREE.Vector3()
        }));
        for (const link of this.links.values()) {
            link.from = link.weight;
            link.to = 0;
        }
        for (const [a,b] of [...model.edges, ...model.exchanges]) {
            const id = `${Math.min(a,b)}:${Math.max(a,b)}`;
            if (!this.links.has(id)) {
                const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
                const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: EDGE_COLOR, transparent: true }));
                line.frustumCulled = false;
                this.links.set(id, { line, a, b, from: 0, weight: 0, strength: 1 });
                this.modelGroup.add(line);
            }
            this.links.get(id).to = 1;
        }
        this.morph = { units, start: performance.now() };
        if (animate) this.viewport.setAttribute('aria-busy', 'true');
        else this.advance(1);
        this.updateRole();
    }

    advance(progress) {
        const t = progress * progress * (3 - 2 * progress);
        this.morph.units.forEach(({ position, scale, target, size }, i) => {
            const mesh = this.nodeMeshes[i];
            mesh.position.lerpVectors(position, target, t);
            mesh.scale.lerpVectors(scale, size, t);
        });
        for (const [id, link] of this.links) {
            if (progress === 1 && !link.to) {
                this.release(link.line);
                this.links.delete(id);
                continue;
            }
            const points = link.line.geometry.attributes.position;
            this.nodeMeshes[link.a].position.toArray(points.array, 0);
            this.nodeMeshes[link.b].position.toArray(points.array, 3);
            points.needsUpdate = true;
            link.weight = link.from + (link.to - link.from) * t;
            link.line.material.opacity = link.strength * link.weight;
        }
        if (progress < 1) return this.requestDraw();
        const count = organizationModels[this.modelKey].positions.length;
        for (const mesh of this.nodeMeshes.splice(count)) this.release(mesh);
        this.morph = null;
        this.viewport.removeAttribute('aria-busy');
    }

    requestDraw() {
        if (!this.renderer || this.raf || !this.visible) return;
        this.raf = requestAnimationFrame(() => {
            this.raf = 0;
            if (!this.visible) return;
            if (this.morph) {
                const progress = (performance.now() - this.morph.start) / MORPH_MS;
                this.advance(this.motion.matches ? 1 : Math.min(1, progress));
            }
            if (this.autoRotate && !this.pointers.size) {
                this.rotation.y += .0035;
                this.applyRotation();
            }
            this.renderer.render(this.scene, this.camera);
            this.humanAI?.draw();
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
        this.morph = null;
        this.viewport.removeAttribute('aria-busy');
        for (const mesh of this.nodeMeshes.splice(0)) this.release(mesh);
        for (const { line } of this.links.values()) this.release(line);
        this.links.clear();
        this.scene?.children.filter(child => child.isGridHelper).forEach(grid => grid.dispose());
        this.renderer?.dispose();
        this.renderer?.forceContextLoss();
        this.renderer = null;
        this.scene = null;
        this.modelGroup = null;
        this.camera = null;
    }
}
