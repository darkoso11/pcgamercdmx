import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CommunityCollaborator } from '../../community/collaborators.data';

@Component({
  selector: 'app-home-community-section',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './home-community-section.component.html',
})
export class HomeCommunitySectionComponent {
  @Input({ required: true }) influencers: CommunityCollaborator[] = [];
}
