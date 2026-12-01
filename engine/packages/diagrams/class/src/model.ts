/**
 * UML relationship kinds supported by the class diagram module.
 * Each kind maps to a distinct visual style (line type + arrowheads).
 */
export type RelationKind =
  | "association"   // A -> B  or  A -- B (undirected)
  | "inheritance"   // Child --|> Parent
  | "realization"   // Class ..|> Interface
  | "composition"   // Whole *-- Part (filled diamond on whole)
  | "aggregation"   // Whole o-- Part (hollow diamond on whole)
  | "dependency";   // A ..> B (dashed open arrow)

/**
 * A single attribute or method belonging to a class.
 * `text` is the normalized display string shown in the class box.
 */
export interface ClassMember {
  /** Normalized display text, e.g. `"+ id: UUID"` or `"+ place(): Order"`. */
  text: string;
  /** `"attribute"` for fields, `"method"` for operations (determined by presence of `()`). */
  kind?: "attribute" | "method";
  /** UML visibility marker: `"+"` public, `"-"` private, `"#"` protected, `"~"` package. */
  visibility?: "+" | "-" | "#" | "~";
  /** Bare identifier name (without visibility or type). */
  name?: string;
  /** Declared type or return type, e.g. `"UUID"` or `"Order"`. */
  type?: string;
}

/**
 * A single UML class with its compartments.
 * Attributes and methods are stored in separate arrays so they can be rendered
 * in distinct compartments with a divider line between them.
 */
export interface ClassNode {
  /** Class identifier, used as the layout node ID and displayed as the class name. */
  name: string;
  /** Optional UML stereotype displayed above the name in guillemets, e.g. `«interface»`. */
  stereotype?: string;
  /** Arbitrary semantic tags (e.g. `["entity", "aggregate"]`). Currently stored but not rendered. */
  tags?: string[];
  /** Ordered list of attribute members for the attributes compartment. */
  attributes: ClassMember[];
  /** Ordered list of method members for the methods compartment. */
  methods: ClassMember[];
}

/**
 * A directed or undirected relationship between two classes.
 * `from` is always the **child / source / part** side;
 * `to` is always the **parent / target / whole** side — regardless of
 * which direction the arrow was written in the YAML.
 */
export interface Relation {
  /** Source end class name. For inheritance this is the subclass. */
  from: string;
  /** Target end class name. For inheritance this is the superclass. */
  to: string;
  kind: RelationKind;
  /**
   * Association only: when `false`, the association is undirected (plain line,
   * no arrowhead). When `true` or omitted, an open arrow points toward `to`.
   */
  directed?: boolean;
  /** Optional label displayed at the midpoint of the relationship line. */
  label?: string;
  /** Multiplicity annotation near the `from` end (e.g. `"1"`, `"*"`, `"1..*"`). */
  fromMult?: string;
  /** Multiplicity annotation near the `to` end. */
  toMult?: string;
}

/**
 * The complete domain model for a class diagram.
 * This is the output of `buildModel()` and the input to `classModelToScene()`.
 */
export interface ClassModel {
  /** Optional accessible diagram title (from `meta.title`). */
  title?: string;
  /** All declared classes, in source-declaration order. */
  classes: ClassNode[];
  /** All declared relationships, in source-declaration order. */
  relations: Relation[];
}
