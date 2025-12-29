import torch.nn as nn
from torchvision import models

class AttributePredictor(nn.Module):
    def __init__(self, n_article, n_colour, n_season, n_usage):
        super().__init__()
        self.backbone = models.resnet18(weights='IMAGENET1K_V1')
        in_features = self.backbone.fc.in_features
        self.backbone.fc = nn.Identity()

        self.head_article = nn.Linear(in_features, n_article)
        self.head_colour = nn.Linear(in_features, n_colour)
        self.head_season = nn.Linear(in_features, n_season)
        self.head_usage = nn.Linear(in_features, n_usage)

    def forward(self, x):
        feat = self.backbone(x)
        return {
            "articleType": self.head_article(feat),
            "baseColour": self.head_colour(feat),
            "season": self.head_season(feat),
            "usage": self.head_usage(feat),
        }
