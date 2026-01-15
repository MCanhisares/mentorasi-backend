import { Module } from '@nestjs/common';
import { PublicLinksService } from './public-links.service';
import { PublicLinksController } from './public-links.controller';

@Module({
  controllers: [PublicLinksController],
  providers: [PublicLinksService],
  exports: [PublicLinksService],
})
export class PublicLinksModule {}