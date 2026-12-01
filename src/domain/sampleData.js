import { COLORS, createField, createEntity } from "./erModel";

const customerFields = [
  createField({ id: "customers_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "customers_email", name: "email", type: "VARCHAR(255)", nullable: false }),
  createField({ id: "customers_name", name: "name", type: "VARCHAR(255)" }),
  createField({ id: "customers_created_at", name: "created_at", type: "TIMESTAMP" }),
];

const addressFields = [
  createField({ id: "addresses_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "addresses_customer_id", name: "customer_id", type: "UUID" }),
  createField({ id: "addresses_city", name: "city", type: "VARCHAR(255)" }),
  createField({ id: "addresses_street", name: "street", type: "TEXT" }),
];

const orderFields = [
  createField({ id: "orders_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "orders_customer_id", name: "customer_id", type: "UUID" }),
  createField({ id: "orders_status", name: "status", type: "VARCHAR(64)" }),
  createField({ id: "orders_placed_at", name: "placed_at", type: "TIMESTAMP" }),
];

const orderItemFields = [
  createField({ id: "order_items_order_id", name: "order_id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "order_items_product_id", name: "product_id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "order_items_quantity", name: "quantity", type: "INTEGER", nullable: false }),
  createField({ id: "order_items_unit_price", name: "unit_price", type: "DECIMAL(10,2)" }),
];

const productFields = [
  createField({ id: "products_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "products_supplier_id", name: "supplier_id", type: "UUID" }),
  createField({ id: "products_sku", name: "sku", type: "VARCHAR(64)", nullable: false }),
  createField({ id: "products_price", name: "price", type: "DECIMAL(10,2)" }),
  createField({ id: "products_metadata", name: "metadata", type: "JSONB" }),
];

const shipmentFields = [
  createField({ id: "shipment_lines_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
  createField({ id: "shipment_lines_order_id", name: "order_id", type: "UUID", nullable: false }),
  createField({ id: "shipment_lines_product_id", name: "product_id", type: "UUID", nullable: false }),
  createField({ id: "shipment_lines_quantity", name: "quantity", type: "INTEGER" }),
];

export const demoEntities = [
  {
    ...createEntity({ id: "customers", name: "customers", x: 120, y: 100, index: 0 }),
    fields: customerFields,
    constraints: [
      {
        id: "constraint_customer_email",
        name: "客户邮箱唯一",
        type: "UNIQUE",
        fieldIds: ["customers_email"],
      },
    ],
  },
  {
    ...createEntity({ id: "addresses", name: "addresses", x: 450, y: 80, index: 1 }),
    color: COLORS[1],
    fields: addressFields,
  },
  {
    ...createEntity({ id: "orders", name: "orders", x: 120, y: 350, index: 2 }),
    color: COLORS[2],
    fields: orderFields,
  },
  {
    ...createEntity({ id: "order_items", name: "order_items", x: 450, y: 340, index: 3 }),
    color: COLORS[3],
    fields: orderItemFields,
  },
  {
    ...createEntity({ id: "products", name: "products", x: 820, y: 310, index: 4 }),
    color: COLORS[4],
    fields: productFields,
    constraints: [
      {
        id: "constraint_product_supplier_sku",
        name: "供应商 SKU 唯一",
        type: "UNIQUE",
        fieldIds: ["products_supplier_id", "products_sku"],
      },
    ],
  },
  {
    ...createEntity({ id: "suppliers", name: "suppliers", x: 1150, y: 80, index: 5 }),
    color: COLORS[5],
    fields: [
      createField({ id: "suppliers_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
      createField({ id: "suppliers_name", name: "name", type: "VARCHAR(255)" }),
      createField({ id: "suppliers_contact", name: "contact", type: "VARCHAR(255)" }),
    ],
  },
  {
    ...createEntity({ id: "warehouses", name: "warehouses", x: 1150, y: 680, index: 6 }),
    color: COLORS[6],
    fields: [
      createField({ id: "warehouses_id", name: "id", type: "UUID", primaryKey: true, nullable: false }),
      createField({ id: "warehouses_code", name: "code", type: "VARCHAR(64)" }),
      createField({ id: "warehouses_region", name: "region", type: "VARCHAR(64)" }),
    ],
  },
  {
    ...createEntity({ id: "inventory", name: "inventory", x: 820, y: 680, index: 7 }),
    color: COLORS[1],
    fields: [
      createField({ id: "inventory_warehouse_id", name: "warehouse_id", type: "UUID", primaryKey: true, nullable: false }),
      createField({ id: "inventory_product_id", name: "product_id", type: "UUID", primaryKey: true, nullable: false }),
      createField({ id: "inventory_quantity", name: "quantity", type: "INTEGER" }),
    ],
  },
  {
    ...createEntity({ id: "shipment_lines", name: "shipment_lines", x: 450, y: 680, index: 8 }),
    color: COLORS[4],
    fields: shipmentFields,
  },
];

export const demoRelationships = [
  {
    id: "rel_addresses_customers",
    name: "客户收货地址",
    sourceId: "addresses",
    targetId: "customers",
    cardinality: "1:1",
    mappings: [
      {
        sourceFieldId: "addresses_customer_id",
        targetFieldId: "customers_id",
        sourceFieldName: "customer_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_orders_customers",
    name: "客户订单",
    sourceId: "orders",
    targetId: "customers",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "orders_customer_id",
        targetFieldId: "customers_id",
        sourceFieldName: "customer_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_products_suppliers",
    name: "供应商产品",
    sourceId: "products",
    targetId: "suppliers",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "products_supplier_id",
        targetFieldId: "suppliers_id",
        sourceFieldName: "supplier_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_order_items_orders",
    name: "订单明细",
    sourceId: "order_items",
    targetId: "orders",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "order_items_order_id",
        targetFieldId: "orders_id",
        sourceFieldName: "order_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_order_items_products",
    name: "明细产品",
    sourceId: "order_items",
    targetId: "products",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "order_items_product_id",
        targetFieldId: "products_id",
        sourceFieldName: "product_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_inventory_products",
    name: "仓库产品库存",
    sourceId: "inventory",
    targetId: "products",
    cardinality: "N:M",
    mappings: [
      {
        sourceFieldId: "inventory_product_id",
        targetFieldId: "products_id",
        sourceFieldName: "product_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_inventory_warehouses",
    name: "库存仓库",
    sourceId: "inventory",
    targetId: "warehouses",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "inventory_warehouse_id",
        targetFieldId: "warehouses_id",
        sourceFieldName: "warehouse_id",
        targetFieldName: "id",
      },
    ],
  },
  {
    id: "rel_shipment_order_items",
    name: "复合外键 · 发货明细",
    sourceId: "shipment_lines",
    targetId: "order_items",
    cardinality: "1:N",
    mappings: [
      {
        sourceFieldId: "shipment_lines_order_id",
        targetFieldId: "order_items_order_id",
        sourceFieldName: "order_id",
        targetFieldName: "order_id",
      },
      {
        sourceFieldId: "shipment_lines_product_id",
        targetFieldId: "order_items_product_id",
        sourceFieldName: "product_id",
        targetFieldName: "product_id",
      },
    ],
  },
];

export function makeDemoSchema() {
  return {
    entities: demoEntities.map((entity) => ({
      ...entity,
      fields: entity.fields.map((field) => ({ ...field })),
      constraints: (entity.constraints || []).map((constraint) => ({
        ...constraint,
        fieldIds: [...constraint.fieldIds],
      })),
    })),
    relationships: demoRelationships.map((relationship) => ({
      ...relationship,
      mappings: relationship.mappings.map((mapping) => ({ ...mapping })),
    })),
  };
}

export function makeLargeSchema(count = 500) {
  const entities = [];
  const relationships = [];
  const columns = 20;

  for (let index = 0; index < count; index += 1) {
    const number = String(index + 1).padStart(3, "0");
    const id = `scale_${number}`;
    const row = Math.floor(index / columns);
    const column = index % columns;
    const fields = [
      createField({
        id: `${id}_id`,
        name: "id",
        type: "BIGINT",
        primaryKey: true,
        nullable: false,
      }),
      createField({
        id: `${id}_tenant_id`,
        name: "tenant_id",
        type: "BIGINT",
        primaryKey: true,
        nullable: false,
      }),
      createField({ id: `${id}_name`, name: "name", type: "VARCHAR(255)" }),
      createField({ id: `${id}_payload`, name: "payload", type: "JSONB" }),
    ];

    entities.push({
      id,
      name: `table_${number}`,
      x: 80 + column * 286,
      y: 80 + row * 84,
      color: COLORS[index % COLORS.length],
      collapsed: true,
      fields,
      constraints: [
        {
          id: `${id}_unique_name`,
          name: "租户内名称唯一",
          type: "UNIQUE",
          fieldIds: [`${id}_tenant_id`, `${id}_name`],
        },
      ],
    });

    if (index > 0) {
      relationships.push({
        id: `rel_scale_${number}`,
        name: "租户链",
        sourceId: id,
        targetId: `scale_${String(index).padStart(3, "0")}`,
        cardinality: "1:N",
        mappings: [
          {
            sourceFieldId: `${id}_tenant_id`,
            targetFieldId: `scale_${String(index).padStart(3, "0")}_tenant_id`,
            sourceFieldName: "tenant_id",
            targetFieldName: "tenant_id",
          },
        ],
      });
    }
  }

  return { entities, relationships };
}
