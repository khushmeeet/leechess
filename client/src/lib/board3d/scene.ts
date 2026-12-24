/** The 3D board: a three.js scene that takes the same instructions chessground
 * does and hands back the same moves.
 *
 * Nothing is drawn unless something changed. Stockfish is running in a worker
 * on the same machine, usually a phone, and a board that repainted itself
 * sixty times a second while the player thought would be taking that time
 * from the engine and the battery both. */

import {
	CircleGeometry,
	DirectionalLight,
	GreaterDepth,
	Group,
	HemisphereLight,
	LessEqualDepth,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	MeshStandardMaterial,
	NeutralToneMapping,
	PCFShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Raycaster,
	RingGeometry,
	Scene,
	ShadowMaterial,
	Shape,
	ShapeGeometry,
	Vector2,
	WebGLRenderer,
	type BufferGeometry,
	type Texture
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { read } from 'chessground/fen';
import type { DrawShape } from 'chessground/draw';
import type { Color, Key } from 'chessground/types';
import type { BoardTheme } from '$lib/boardThemes';
import type { CheckState } from '$lib/boardCheck';
import type { Eliminated } from '$lib/eliminated';
import {
	ASPECT,
	BOARD_HALF,
	CAMERA,
	CAMERA_POSITION,
	carry,
	resolvePress,
	SLAB,
	squareToWorld,
	TRAY,
	trayToWorld,
	unproject,
	VERTICAL_FOV,
	worldToSquare,
	type ScreenPoint
} from './geometry';
import { buildPieces, type PieceGeometries } from './pieces';
import { planPosition, type PlacedPiece } from './position';
import { pieceSet3d, type Finish, type PieceSet3dId } from './sets';
import { boardTop, checkGlow, frameColor, pieceGrain } from './textures';

const MOVE_MS = 240;
/** How far a pointer travels before a press is a drag and not a click. */
const DRAG_PX = { mouse: 4, touch: 9 };

const GREEN = '#2f8f46';
const SHAPE_COLORS: Record<string, string> = {
	green: GREEN,
	red: '#c23b2e',
	blue: '#2f6fd0',
	yellow: '#e68f00'
};

/** What may be done with the board right now. */
export interface BoardRules {
	turnColor: Color;
	movableColor?: Color;
	dests?: Map<Key, Key[]>;
	viewOnly: boolean;
}

export interface BoardMarks {
	lastMove?: [Key, Key];
	check: CheckState | null;
	shapes: DrawShape[];
}

interface Man extends PlacedPiece {
	mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>;
}

interface Tween {
	start: number;
	duration: number;
	step: (progress: number) => void;
	done?: () => void;
}

interface Press {
	id: number;
	key: Key;
	startX: number;
	startY: number;
	/** The point on the board's surface under the pointer when it went down. */
	grab: { x: number; z: number };
	threshold: number;
	/** The piece was already selected, so letting go without moving drops it. */
	wasSelected: boolean;
	dragging: boolean;
}

export class BoardScene {
	private renderer: WebGLRenderer;
	private scene = new Scene();
	private camera = new PerspectiveCamera(VERTICAL_FOV, ASPECT, 5, 60);
	private raycaster = new Raycaster();

	private geometries!: PieceGeometries;
	private ink!: Record<Color, MeshPhysicalMaterial>;
	private set: PieceSet3dId | undefined;
	private top: MeshStandardMaterial;
	private slab: MeshStandardMaterial;
	private glows: Partial<Record<'check' | 'mate', Texture>> = {};
	private grain: Texture | undefined;
	private environment: { texture: Texture; dispose: () => void };
	private pieceLayer = new Group();
	/** Apart from the men in play, so that nobody can press one. */
	private trayLayer = new Group();
	private markLayer = new Group();
	private hoverLayer = new Group();

	private men = new Map<Key, Man>();
	/** The men each side has lost, in the order they stand in. */
	private tray: Record<Color, Man[]> = { white: [], black: [] };
	private tweens = new Map<object, Tween>();
	private frame = 0;
	/** What the canvas was last sized to. */
	private size = '';
	private painted = false;

	private orientation: Color = 'white';
	private rules: BoardRules = { turnColor: 'white', viewOnly: true };
	private marks: BoardMarks = { check: null, shapes: [] };
	private selected: Key | undefined;
	private hovered: Key | undefined;
	private press: Press | undefined;
	/** The pointer that last went down did something, so it was not a scroll. */
	private pressUsed = false;
	/** A move has been handed over and the answer to it has not come back. */
	private awaiting = false;

	private listeners = new AbortController();
	private still = matchMedia('(prefers-reduced-motion: reduce)');

	/** Throws if the browser cannot give the canvas a WebGL context. */
	constructor(
		private canvas: HTMLCanvasElement,
		set: PieceSet3dId,
		private onmove: (orig: Key, dest: Key) => void
	) {
		this.renderer = new WebGLRenderer({
			canvas,
			antialias: true,
			// the page shows through: only the board is drawn, and its shadow
			alpha: true,
			powerPreference: 'low-power'
		});
		this.renderer.toneMapping = NeutralToneMapping;
		this.renderer.toneMappingExposure = 1.05;
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = PCFShadowMap;

		this.camera.position.set(CAMERA_POSITION.x, CAMERA_POSITION.y, CAMERA_POSITION.z);
		this.camera.lookAt(0, CAMERA.target.y, CAMERA.target.z);
		this.camera.updateMatrixWorld();

		this.top = new MeshStandardMaterial({ roughness: 0.62 });
		this.slab = new MeshStandardMaterial({ roughness: 0.55 });
		this.environment = this.light();
		this.setPieces(set);
		this.furnish();
		this.scene.add(this.pieceLayer, this.trayLayer, this.markLayer, this.hoverLayer);
		this.listen();
	}

	private light(): { texture: Texture; dispose: () => void } {
		const pmrem = new PMREMGenerator(this.renderer);
		const room = new RoomEnvironment();
		const environment = pmrem.fromScene(room, 0.04);
		room.dispose();
		pmrem.dispose();
		this.scene.environment = environment.texture;
		this.scene.environmentIntensity = 0.42;

		this.scene.add(new HemisphereLight('#fff8ee', '#4a3020', 0.5));
		// Over the player's left shoulder and high, so shadows run away to the
		// right and stay short enough not to be read as marks on a square.
		const lamp = new DirectionalLight('#fff1de', 2.15);
		lamp.position.set(-7, 11, 1);
		lamp.castShadow = true;
		lamp.shadow.mapSize.set(2048, 2048);
		lamp.shadow.radius = 3;
		lamp.shadow.bias = -0.0004;
		lamp.shadow.normalBias = 0.02;
		Object.assign(lamp.shadow.camera, {
			left: -7,
			right: 7,
			top: 7,
			bottom: -7,
			near: 4,
			far: 26
		});
		this.scene.add(lamp);
		return environment;
	}

	private furnish() {
		// What the board stands on is the page itself, so all there is of it is
		// the shadow — without one the board looks pasted on.
		const ground = new Mesh(
			new PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
			new ShadowMaterial({ opacity: 0.28 })
		);
		ground.position.y = -SLAB;
		ground.receiveShadow = true;

		const slab = new Mesh(
			new RoundedBoxGeometry(BOARD_HALF * 2, SLAB, BOARD_HALF * 2, 3, 0.05),
			this.slab
		);
		slab.position.y = -SLAB / 2 - 0.002;
		slab.castShadow = slab.receiveShadow = true;

		// inset by the slab's rounded edge, so the edge is what catches the light
		const face = new Mesh(
			new PlaneGeometry(BOARD_HALF * 2 - 0.08, BOARD_HALF * 2 - 0.08).rotateX(-Math.PI / 2),
			this.top
		);
		const uv = face.geometry.getAttribute('uv');
		const trim = 0.04 / (BOARD_HALF * 2);
		for (let i = 0; i < uv.count; i++) {
			uv.setXY(i, trim + uv.getX(i) * (1 - 2 * trim), trim + uv.getY(i) * (1 - 2 * trim));
		}
		face.receiveShadow = true;
		this.scene.add(ground, slab, face);
	}

	// ---- What the page tells the board -------------------------------------

	resize(width: number, height: number) {
		if (!width || !height) return;
		// Told once on starting whether or not anything changed; a frame is dear
		// enough, on a machine with no GPU above all, not to draw one twice.
		const ratio = Math.min(window.devicePixelRatio, 2);
		const size = `${width}x${height}@${ratio}`;
		if (size === this.size) return;
		this.size = size;
		this.renderer.setPixelRatio(ratio);
		this.renderer.setSize(width, height, false);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		// Now, not next frame: sizing a canvas empties it, and the browser is
		// about to paint. Unless there was nothing on it yet to lose.
		if (this.painted) this.paint();
		else this.draw();
	}

	setLook(theme: BoardTheme, orientation: Color) {
		this.top.map?.dispose();
		this.top.map = boardTop(theme, orientation);
		this.top.needsUpdate = true;
		this.slab.color.set(frameColor(theme));
		if (orientation !== this.orientation) {
			this.orientation = orientation;
			this.release();
			this.settle();
			for (const [key, man] of this.men) this.stand(man, key);
			for (const man of this.trayMen()) this.line(man, false);
		}
		this.renderMarks();
	}

	/** Play with another set. The men stay where they are. */
	setPieces(id: PieceSet3dId) {
		if (id === this.set) return;
		this.set = id;
		// one on its way off the board is in nobody's list to be changed
		this.settle();
		const { shape, white, black } = pieceSet3d(id);
		const old = [...Object.values(this.geometries ?? {}), ...Object.values(this.ink ?? {})];
		this.geometries = buildPieces(shape);
		this.ink = { white: this.finish(white), black: this.finish(black) };
		for (const { mesh, role, color } of [...this.men.values(), ...this.trayMen()]) {
			mesh.geometry = this.geometries[role];
			mesh.material = this.ink[color];
		}
		for (const thing of old) thing.dispose();
		this.draw();
	}

	private finish({ color, roughness, metal, varnish = 0, grain }: Finish): MeshPhysicalMaterial {
		const material = new MeshPhysicalMaterial({
			vertexColors: true,
			color,
			roughness,
			clearcoat: varnish,
			clearcoatRoughness: 0.35,
			map: grain ? (this.grain ??= pieceGrain()) : null
		});
		if (metal) {
			// Metal has no colour but what it reflects, and the room is turned
			// down low for the sake of the wood.
			material.metalness = 1;
			material.envMap = this.environment.texture;
			material.envMapIntensity = 1.1;
		}
		return material;
	}

	/** Bring the men to a position, from wherever they are — including halfway
	 * through a move, or on a square the game did not accept. */
	setPosition(fen: string, animate = true) {
		const target = read(fen) as Map<Key, PlacedPiece>;
		const plan = planPosition(this.men, target);
		this.awaiting = false;
		const held = this.press && this.men.get(this.press.key);

		const travelling = plan.moves.map(({ from, to }) => ({ man: this.men.get(from)!, to }));
		for (const { from } of plan.moves) this.men.delete(from);
		for (const key of plan.removed) this.lift(key, animate);
		for (const key of plan.added) this.place(key, target.get(key)!);
		for (const { man, to } of travelling) {
			this.men.set(to, man);
			this.travel(man, to, animate);
		}

		// The press outlives a position in which its piece has not moved.
		if (this.press && this.men.get(this.press.key) !== held) this.release();
		const selected = this.selected && this.men.get(this.selected);
		if (!selected || selected.color !== this.rules.movableColor) this.selected = undefined;
		this.renderMarks();
	}

	/** Stand the captured men beside the board. One just taken appears in its
	 * place in the row, and the others make room for it. */
	setEliminated(eliminated: Eliminated, animate = true) {
		for (const color of ['white', 'black'] as const) {
			const before = [...this.tray[color]];
			this.tray[color] = eliminated[color].map((role) => {
				const at = before.findIndex((man) => man.role === role);
				if (at >= 0) return before.splice(at, 1)[0];
				const mesh = this.carve({ color, role });
				mesh.scale.setScalar(0.001);
				this.trayLayer.add(mesh);
				return { color, role, mesh };
			});
			for (const man of this.tray[color]) this.line(man, animate);
			// taken back, or another game
			for (const { mesh } of before) this.shrink(mesh, animate);
		}
	}

	setRules(rules: BoardRules) {
		this.rules = rules;
		if (!this.canMove()) {
			this.release();
			this.selected = undefined;
		}
		this.renderMarks();
	}

	setMarks(marks: BoardMarks) {
		this.marks = marks;
		this.renderMarks();
	}

	destroy() {
		this.listeners.abort();
		cancelAnimationFrame(this.frame);
		this.frame = -1;
		this.scene.traverse((object) => {
			if (object instanceof DirectionalLight) object.dispose(); // its shadow map
			if (!(object instanceof Mesh)) return;
			object.geometry.dispose();
			for (const material of [object.material].flat()) {
				(material as MeshBasicMaterial).map?.dispose();
				material.dispose();
			}
		});
		for (const geometry of Object.values(this.geometries)) geometry.dispose();
		for (const material of Object.values(this.ink)) material.dispose();
		for (const glow of Object.values(this.glows)) glow.dispose();
		this.grain?.dispose();
		this.environment.dispose();
		this.renderer.dispose();
		// Disposing empties the context but keeps it, and a browser allows a page
		// only so many: a run of puzzles, each with its own board, uses them up.
		if (!this.renderer.getContext().isContextLost()) this.renderer.forceContextLoss();
	}

	// ---- Pieces ------------------------------------------------------------

	private stand(man: Man, key: Key) {
		const { x, z } = squareToWorld(key, this.orientation);
		man.mesh.position.set(x, 0, z);
	}

	private carve(piece: PlacedPiece): Man['mesh'] {
		const mesh = new Mesh(this.geometries[piece.role], this.ink[piece.color]);
		mesh.castShadow = mesh.receiveShadow = true;
		// Turned a little toward the other side, not square-on: a knight is only
		// a knight in profile, and the profile has to face the player.
		if (piece.role === 'knight') mesh.rotation.y = -0.35;
		return mesh;
	}

	private place(key: Key, piece: PlacedPiece) {
		const mesh = this.carve(piece);
		const man: Man = { color: piece.color, role: piece.role, mesh };
		this.men.set(key, man);
		this.stand(man, key);
		this.pieceLayer.add(mesh);
	}

	private lift(key: Key, animate: boolean) {
		const man = this.men.get(key);
		if (!man) return;
		this.men.delete(key);
		this.shrink(man.mesh, animate);
	}

	/** Away to nothing, where it stands. */
	private shrink(mesh: Mesh, animate: boolean) {
		const from = mesh.scale.x;
		this.tween(
			mesh,
			animate,
			(p) => mesh.scale.setScalar(Math.max(0.001, from * (1 - p))),
			() => {
				mesh.removeFromParent();
			}
		);
	}

	private trayMen(): Man[] {
		return [...this.tray.white, ...this.tray.black];
	}

	/** Bring a captured man to its place in the row: along it if it is standing
	 * there already, up out of the table if it is new. Size and place go in one
	 * motion, since a second capture may come while the first is still growing. */
	private line(man: Man, animate: boolean) {
		const { mesh, color } = man;
		const { x, y, z } = trayToWorld(color, this.tray[color].indexOf(man), this.orientation);
		const size = mesh.scale.x;
		const from = size < 0.01 ? x : mesh.position.x;
		// one not yet begun would still carry him off to where he last belonged
		this.tweens.delete(mesh);
		if (from === x && size === TRAY.scale && mesh.position.z === z) return;
		this.tween(mesh, animate, (p) => {
			mesh.position.set(from + (x - from) * p, y, z);
			mesh.scale.setScalar(size + (TRAY.scale - size) * p);
		});
	}

	private travel(man: Man, to: Key, animate: boolean) {
		const { mesh } = man;
		const from = mesh.position.clone();
		const { x, z } = squareToWorld(to, this.orientation);
		const length = Math.hypot(x - from.x, z - from.z);
		// a knight jumps; everything else is slid, barely off the board
		const hop = man.role === 'knight' && length > 1 ? 0.75 : length > 0.6 ? 0.1 : 0;
		this.tween(mesh, animate, (p) => {
			mesh.position.set(
				from.x + (x - from.x) * p,
				from.y * (1 - p) + Math.sin(Math.PI * p) * hop,
				from.z + (z - from.z) * p
			);
		});
	}

	// ---- The player's hand -------------------------------------------------

	private canMove(): boolean {
		const { viewOnly, movableColor, turnColor } = this.rules;
		return !viewOnly && !this.awaiting && movableColor === turnColor;
	}

	private isMovable = (key: Key): boolean =>
		this.canMove() && this.men.get(key)?.color === this.rules.movableColor;

	private destsOf(key: Key | undefined): Key[] {
		return (key && this.rules.dests?.get(key)) || [];
	}

	private pointAt(event: { clientX: number; clientY: number }): ScreenPoint {
		// measured every time: the page may have moved the board since
		const box = this.canvas.getBoundingClientRect();
		return {
			x: (event.clientX - box.left) / box.width,
			y: (event.clientY - box.top) / box.height
		};
	}

	private squareAt(event: { clientX: number; clientY: number }): Key | undefined {
		const point = this.pointAt(event);
		this.raycaster.setFromCamera(new Vector2(point.x * 2 - 1, 1 - point.y * 2), this.camera);
		const hit = this.raycaster.intersectObjects(this.pieceLayer.children, false)[0]?.object;
		let piece: Key | undefined;
		for (const [key, man] of this.men) if (man.mesh === hit) piece = key;
		return resolvePress({
			surface: unproject(point),
			piece,
			orientation: this.orientation,
			selected: this.selected,
			dests: this.destsOf(this.selected),
			isMovable: this.isMovable
		});
	}

	private listen() {
		const { canvas } = this;
		const options = { signal: this.listeners.signal };
		canvas.addEventListener('pointerdown', (event) => this.onDown(event), options);
		canvas.addEventListener('pointermove', (event) => this.onMove(event), options);
		canvas.addEventListener('pointerup', (event) => this.onUp(event), options);
		canvas.addEventListener('pointercancel', () => this.release(), options);
		canvas.addEventListener('pointerleave', () => this.hover(undefined), options);
		// A touch that means something to the game must not also scroll the page;
		// one that does not — an empty square, somebody else's turn, a review
		// board — is left alone, or a phone could not scroll past the board.
		canvas.addEventListener(
			'touchstart',
			(event) => {
				// pointerdown has been and gone by now, and taken the move if there
				// was one — so ask what it did, not what could still be done. The
				// click this also prevents would land on the promotion picker that
				// the move has just put under the finger.
				if (event.touches.length === 1 && this.pressUsed) event.preventDefault();
			},
			{ ...options, passive: false }
		);
		// as chessground does: a menu over the board swallows the end of a press
		canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options);
	}

	private onDown(event: PointerEvent) {
		if (!event.isPrimary) return;
		this.pressUsed = false;
		// Ctrl and the main button is how a Mac asks for a menu
		if (event.button !== 0 || event.ctrlKey || !this.canMove()) return;
		const key = this.squareAt(event);
		if (key && this.selected && this.destsOf(this.selected).includes(key)) {
			this.pressUsed = true;
			this.play(this.selected, key, true);
			return;
		}
		if (!key || !this.isMovable(key)) {
			this.select(undefined);
			return;
		}
		this.pressUsed = true;
		this.press = {
			id: event.pointerId,
			key,
			startX: event.clientX,
			startY: event.clientY,
			grab: unproject(this.pointAt(event)),
			threshold: event.pointerType === 'mouse' ? DRAG_PX.mouse : DRAG_PX.touch,
			wasSelected: this.selected === key,
			dragging: false
		};
		this.canvas.setPointerCapture(event.pointerId);
		this.select(key);
	}

	private onMove(event: PointerEvent) {
		const { press } = this;
		if (!press) {
			if (event.pointerType !== 'mouse') return;
			const key = this.canMove() ? this.squareAt(event) : undefined;
			const isDest = key !== undefined && this.destsOf(this.selected).includes(key);
			this.canvas.style.cursor = isDest || (key && this.isMovable(key)) ? 'pointer' : '';
			this.hover(isDest ? key : undefined);
			return;
		}
		if (event.pointerId !== press.id) return;
		if (!event.buttons) {
			// let go of somewhere we did not hear about
			this.release();
			this.select(undefined);
			return;
		}
		if (!press.dragging) {
			const moved = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
			if (moved < press.threshold) return;
			press.dragging = true;
			this.canvas.style.cursor = 'grabbing';
		}
		const man = this.men.get(press.key);
		if (!man) return;
		// Once it is in the air the only square that matters is the one it would
		// come down on.
		const { x, z } = this.carried(press, event);
		const limit = BOARD_HALF - 0.1;
		this.tweens.delete(man.mesh);
		man.mesh.position.set(
			Math.max(-limit, Math.min(limit, x)),
			0.18,
			Math.max(-limit, Math.min(limit, z))
		);
		const over = worldToSquare(x, z, this.orientation);
		this.hover(over && this.destsOf(press.key).includes(over) ? over : undefined);
		this.draw();
	}

	private onUp(event: PointerEvent) {
		const { press } = this;
		if (!press || event.pointerId !== press.id) return;
		if (!press.dragging) {
			this.press = undefined;
			if (press.wasSelected) this.select(undefined);
			return;
		}
		const { x, z } = this.carried(press, event);
		const dest = worldToSquare(x, z, this.orientation);
		if (dest && this.destsOf(press.key).includes(dest)) {
			this.press = undefined;
			this.play(press.key, dest, true);
			return;
		}
		this.release();
		if (dest !== press.key) this.select(undefined);
	}

	private carried(press: Press, event: PointerEvent) {
		const home = squareToWorld(press.key, this.orientation);
		return carry(home, press.grab, unproject(this.pointAt(event)));
	}

	/** Let go of whatever is held, back onto its own square. */
	private release() {
		const { press } = this;
		this.press = undefined;
		this.canvas.style.cursor = '';
		this.hover(undefined);
		const man = press?.dragging && this.men.get(press.key);
		if (man) this.travel(man, press.key, true);
	}

	private select(key: Key | undefined) {
		this.selected = key;
		this.hover(undefined);
		this.renderMarks();
	}

	/** Make the move on the board, then report it. The position that comes back
	 * confirms it, adds what the move implied (a rook, a promotion), or — by way
	 * of `setPosition` with the old FEN — takes it back. */
	private play(orig: Key, dest: Key, animate: boolean) {
		const man = this.men.get(orig);
		if (!man) return;
		this.lift(dest, animate);
		this.men.delete(orig);
		this.men.set(dest, man);
		this.travel(man, dest, animate);
		this.awaiting = true;
		this.canvas.style.cursor = '';
		this.select(undefined);
		this.onmove(orig, dest);
	}

	// ---- Marks on the board ------------------------------------------------

	private clear(layer: Group) {
		for (const child of [...layer.children] as Mesh<BufferGeometry, MeshBasicMaterial>[]) {
			layer.remove(child);
			child.geometry.dispose();
			child.material.dispose();
		}
	}

	/** Something flat lying on the board. `ghost` draws it a second time, faint,
	 * where a piece is standing in front of it. */
	private lay(
		layer: Group,
		geometry: BufferGeometry,
		look: { color?: string; opacity?: number; map?: Texture; order: number; ghost?: number },
		at?: Key
	) {
		const { color = '#ffffff', opacity = 1, map, order, ghost } = look;
		const add = (alpha: number, behind: boolean) => {
			const mesh = new Mesh(
				geometry,
				new MeshBasicMaterial({
					color,
					opacity: alpha,
					map: map ?? null,
					transparent: true,
					depthWrite: false,
					depthFunc: behind ? GreaterDepth : LessEqualDepth,
					toneMapped: false
				})
			);
			mesh.position.y = 0.004 + order * 0.001;
			mesh.renderOrder = order;
			if (at) {
				const { x, z } = squareToWorld(at, this.orientation);
				mesh.position.x = x;
				mesh.position.z = z;
			}
			layer.add(mesh);
		};
		add(opacity, false);
		if (ghost) add(ghost, true);
	}

	private square = () => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	private ring = (inner: number, outer: number) =>
		new RingGeometry(inner, outer, 48).rotateX(-Math.PI / 2);

	private renderMarks() {
		this.clear(this.markLayer);
		const { lastMove, check, shapes } = this.marks;
		const layer = this.markLayer;

		for (const key of lastMove ?? []) {
			this.lay(layer, this.square(), { color: '#a9c22c', opacity: 0.42, order: 1 }, key);
		}
		if (this.selected) {
			this.lay(layer, this.square(), { color: GREEN, opacity: 0.55, order: 2 }, this.selected);
		}
		if (check) {
			const king = [...this.men].find(
				([, man]) => man.role === 'king' && man.color === check.color
			);
			const depth = check.mate ? 'mate' : 'check';
			const map = (this.glows[depth] ??= checkGlow(check.mate));
			if (king) this.lay(layer, this.square(), { map, order: 3 }, king[0]);
		}
		for (const key of this.destsOf(this.selected)) {
			if (this.men.has(key)) {
				this.lay(layer, this.ring(0.39, 0.48), { color: '#c8402f', opacity: 0.9, order: 4 }, key);
			} else {
				// a dark edge under a pale ring, to show on either kind of square
				this.lay(layer, this.ring(0.2, 0.33), { color: '#143d1e', opacity: 0.55, order: 4 }, key);
				this.lay(
					layer,
					this.ring(0.225, 0.305),
					{ color: '#f3f7dc', opacity: 0.95, order: 5 },
					key
				);
			}
		}
		for (const shape of shapes) this.renderShape(shape);
		this.draw();
	}

	private renderShape({ orig, dest, brush }: DrawShape) {
		const look = {
			color: SHAPE_COLORS[brush ?? 'green'] ?? GREEN,
			opacity: 0.92,
			order: 6,
			ghost: 0.4
		};
		if (!dest || dest === orig) {
			this.lay(this.markLayer, this.ring(0.4, 0.48), look, orig as Key);
			return;
		}
		const from = squareToWorld(orig as Key, this.orientation);
		const to = squareToWorld(dest, this.orientation);
		const length = Math.hypot(to.x - from.x, to.z - from.z);
		const tail = 0.3;
		const tip = length - 0.08;
		const neck = tip - 0.42;
		const arrow = new Shape();
		arrow.moveTo(tail, -0.085);
		arrow.lineTo(neck, -0.085);
		arrow.lineTo(neck, -0.24);
		arrow.lineTo(tip, 0);
		arrow.lineTo(neck, 0.24);
		arrow.lineTo(neck, 0.085);
		arrow.lineTo(tail, 0.085);
		arrow.closePath();
		const geometry = new ShapeGeometry(arrow)
			.rotateX(-Math.PI / 2)
			.rotateY(-Math.atan2(to.z - from.z, to.x - from.x));
		this.lay(this.markLayer, geometry, look, orig as Key);
	}

	/** The square a move would land on if it were made now. */
	private hover(key: Key | undefined) {
		if (key === this.hovered) return;
		this.hovered = key;
		this.clear(this.hoverLayer);
		if (key) {
			this.lay(this.hoverLayer, this.square(), { color: GREEN, opacity: 0.4, order: 3 }, key);
			if (!this.men.has(key)) {
				const dot = new CircleGeometry(0.225, 32).rotateX(-Math.PI / 2);
				this.lay(this.hoverLayer, dot, { color: '#f3f7dc', opacity: 0.95, order: 5 }, key);
			}
		}
		this.draw();
	}

	// ---- Drawing -----------------------------------------------------------

	private tween(
		owner: object,
		animate: boolean,
		step: (progress: number) => void,
		done?: () => void
	) {
		if (!animate || this.still.matches) {
			this.tweens.delete(owner);
			step(1);
			done?.();
		} else {
			this.tweens.set(owner, { start: performance.now(), duration: MOVE_MS, step, done });
		}
		this.draw();
	}

	/** Everything in motion arrives now. */
	private settle() {
		const tweens = [...this.tweens.values()];
		this.tweens.clear();
		for (const { step, done } of tweens) {
			step(1);
			done?.();
		}
	}

	/** Ask for one frame. Asking again before it comes costs nothing. */
	private draw() {
		if (this.frame) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			this.paint();
		});
	}

	private paint() {
		const now = performance.now();
		for (const [owner, { start, duration, step, done }] of [...this.tweens]) {
			const t = Math.min(1, Math.max(0, (now - start) / duration));
			step(1 - (1 - t) ** 3);
			if (t < 1) continue;
			this.tweens.delete(owner);
			done?.();
		}
		this.renderer.render(this.scene, this.camera);
		this.painted = true;
		if (this.tweens.size) this.draw();
	}
}
