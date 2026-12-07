/**
 * UML use case diagram domain model.
 *
 * The model is intentionally semantic only: it stores names, the optional
 * system boundary label, and relationship kinds. All colours, fonts, sizes,
 * and other presentation details live in the theme and in the engine's
 * post-layout style cascade, never in this model.
 */

/**
 * UML use case relationship kinds.
 * Each kind maps to a distinct line style and arrowhead.
 */
export type UseCaseRelationKind =
  | "association"    // Actor ↔ use case (solid line, optionally directed)
  | "include"        // Base use case ⤏ included use case (dashed, «include»)
  | "extend"         // Extending use case ⤏ base use case (dashed, «extend»)
  | "generalization"; // Child --|> parent (solid line, hollow triangle)

/** An actor participating in the system. `id` is both the reference and label. */
export interface UseCaseActor {
  /** Unique actor name, referenced by relationships and used as source ID. */
  id: string;
}

/** A single use case (rendered as an ellipse). */
export interface UseCaseNode {
  /** Unique use case name, referenced by relationships and used as source ID. */
  id: string;
}

/**
 * A third-party component that participates in the system from the outside.
 * Rendered as a UML component box to the right of the system boundary and
 * connected to use cases with associations (for example a payment gateway).
 */
export interface UseCaseComponent {
  /** Unique component name, referenced by relationships and used as source ID. */
  id: string;
}

/** Discriminated node kinds used for relationship validation. */
export type UseCaseNodeKind = "actor" | "usecase" | "component";

/**
 * A relationship between two model nodes.
 * `from`/`to` reference names declared in `actors` or `usecases`.
 */
export interface UseCaseRelation {
  /** Source node name. For generalization this is the child/specialized node. */
  from: string;
  /** Target node name. For generalization this is the parent/general node. */
  to: string;
  kind: UseCaseRelationKind;
  /**
   * Association only: `false` renders a plain undirected line.
   * When `true` or omitted, an open arrow points toward `to`.
   */
  directed?: boolean;
  /** Optional label for associations and generalizations. */
  label?: string;
}

/**
 * Complete domain model for a use case diagram.
 * Output of `buildModel()` and input to `useCaseModelToScene()`.
 */
export interface UseCaseModel {
  /** Optional accessible diagram title (from `meta.title`). */
  title?: string;
  /** Optional system boundary label drawn around all use cases. */
  system?: string;
  /** Actors in declaration order. */
  actors: UseCaseActor[];
  /** Use cases in declaration order. */
  useCases: UseCaseNode[];
  /** External/third-party components in declaration order (drawn right of the system). */
  components: UseCaseComponent[];
  /** Relationships in declaration order. */
  relations: UseCaseRelation[];
}
