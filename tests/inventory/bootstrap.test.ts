import {it,expect} from 'vitest';
import {PrismaClient} from '@prisma/client';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {initializeDatabase,verifySchemaSync} from '../../src/lib/bootstrap';
it('fresh actual migration bootstrap is repeatable and refuses missing mapped columns outside weighbridge',async()=>{
 const root=mkdtempSync(tmpdir()+'/mbm-bootstrap-');
 const db=new PrismaClient({datasources:{db:{url:`file:${root}/fresh.db`}}});
 try{
  await initializeDatabase(db);
  const before=await db.$queryRawUnsafe('SELECT * FROM schema_migrations ORDER BY version');
  const materials=await db.material.findMany({orderBy:{id:'asc'}});
  await initializeDatabase(db);
  expect(await db.$queryRawUnsafe('SELECT * FROM schema_migrations ORDER BY version')).toEqual(before);
  expect(await db.material.findMany({orderBy:{id:'asc'}})).toEqual(materials);
  await db.$executeRawUnsafe('ALTER TABLE outgoing_sales RENAME COLUMN party_name TO deliberately_missing_party_name');
  await expect(verifySchemaSync(db)).rejects.toThrow('outgoing_sales.party_name');
  await db.$executeRawUnsafe('ALTER TABLE outgoing_sales RENAME COLUMN deliberately_missing_party_name TO party_name');
  await db.$executeRawUnsafe('ALTER TABLE inventory_stock RENAME COLUMN unit TO deliberately_missing_unit');
  await expect(verifySchemaSync(db)).rejects.toThrow('inventory_stock.unit');
 }finally{await db.$disconnect()}
});
