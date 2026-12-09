import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { FoundItem } from '../models/FoundItem.js';
import { LostItem } from '../models/LostItem.js';
import { User } from '../models/User.js';
import { orchestrateReportInvestigation } from '../services/agents/orchestrator.js';

async function seedDemoScenario() {
  const connected = await connectDatabase();
  if (!connected) {
    throw new Error('MONGODB_URI must be configured in .env to run seed:demo');
  }

  const passwordHash = await bcrypt.hash('DemoPass123!', 12);

  const [demoOwner, demoFinder, demoReviewer] = await Promise.all([
    User.findOneAndUpdate(
      { email: 'demo.owner@traceback.local' },
      {
        $setOnInsert: {
          name: 'Demo Owner (Student)',
          email: 'demo.owner@traceback.local',
          passwordHash,
          role: 'user'
        }
      },
      { upsert: true, new: true }
    ),
    User.findOneAndUpdate(
      { email: 'demo.finder@traceback.local' },
      {
        $setOnInsert: {
          name: 'Demo Finder (Library Staff)',
          email: 'demo.finder@traceback.local',
          passwordHash,
          role: 'user'
        }
      },
      { upsert: true, new: true }
    ),
    User.findOneAndUpdate(
      { email: 'demo.reviewer@traceback.local' },
      {
        $setOnInsert: {
          name: 'Demo Security Reviewer',
          email: 'demo.reviewer@traceback.local',
          passwordHash,
          role: 'reviewer'
        }
      },
      { upsert: true, new: true }
    )
  ]);

  const existingLost = await LostItem.findOne({
    isDemoData: true,
    title: '[DEMO] Matte Black Sony WF-1000XM5 Earbuds Case'
  });

  if (!existingLost) {
    const baseLostTime = new Date(Date.now() - 6 * 3600000);
    const lost = await LostItem.create({
      reporterId: demoOwner._id,
      reporterAlias: 'Demo Student',
      title: '[DEMO] Matte Black Sony WF-1000XM5 Earbuds Case',
      category: 'ELECTRONICS',
      description:
        'Matte black Sony wireless earbuds charging case with a small scuff near the USB-C charging port, last seen on 2nd floor reading table.',
      locationLabel: 'Aurora University Library 2nd Floor',
      geoCoordinates: { lat: 17.445, lng: 78.349 },
      lostAt: baseLostTime,
      privateIdentifyingDetails: 'Blue star sticker inside lid; left earbud mesh slightly dented',
      isDemoData: true
    });

    const found = await FoundItem.create({
      finderId: demoFinder._id,
      finderAlias: 'Demo Library Desk',
      title: '[DEMO] Black Sony Wireless Earbuds Charging Case',
      category: 'ELECTRONICS',
      description:
        'Found a matte black Sony earbuds case near the 2nd floor reading desks with light scuffing near USB-C port.',
      locationLabel: 'Aurora University Library Reading Room 2F',
      geoCoordinates: { lat: 17.4452, lng: 78.3491 },
      foundAt: new Date(baseLostTime.getTime() + 2 * 3600000),
      custodyInfo: 'Main Library Security Desk (Ref #DEMO-104)',
      privateIdentifyingDetails: 'Blue star sticker inside charging lid',
      isDemoData: true
    });

    await orchestrateReportInvestigation('lost', lost._id.toString());
    await orchestrateReportInvestigation('found', found._id.toString());
    logger.info('Seeded labelled demo scenario successfully', {
      lostId: lost._id.toString(),
      foundId: found._id.toString(),
      reviewerEmail: demoReviewer.email
    });
  } else {
    logger.info('Demo scenario already seeded');
  }

  await disconnectDatabase();
}

seedDemoScenario().catch((err) => {
  console.error(err);
  process.exit(1);
});
