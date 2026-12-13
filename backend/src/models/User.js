const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true
    },
    passwordHash: {
      type: String,
      required: false,
      default: null
    },
    authProviders: {
      password: {
        type: Boolean,
        default: true
      },
      googleSub: {
        type: String,
        default: null,
        trim: true
      },
      appleSub: {
        type: String,
        default: null,
        trim: true
      }
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user'
    },
    lastLoginAt: {
      type: Date,
      default: null
    },
    // Privacy notice the reader accepted, and whether their reading activity
    // may be used to personalise the feed (DPDP Act 2023: purpose-specific consent).
    consent: {
      policyVersion: { type: String, default: '' },
      acceptedAt: { type: Date, default: null },
      personalization: { type: Boolean, default: true },
      updatedAt: { type: Date, default: null }
    },
    preferences: {
      language: {
        type: String,
        default: 'en',
        trim: true,
        lowercase: true
      },
      categories: {
        type: [String],
        default: []
      },
      // Home region for local news: ISO 3166-2:IN state code and district id.
      region: {
        state: { type: String, default: '', trim: true, uppercase: true },
        district: { type: String, default: '', trim: true, lowercase: true }
      },
      // Source names as shown on cards (e.g. "The Hindu").
      followedSources: {
        type: [String],
        default: []
      },
      mutedSources: {
        type: [String],
        default: []
      },
      mutedCategories: {
        type: [String],
        default: []
      },
      notifications: {
        enabled: {
          type: Boolean,
          default: true
        },
        breakingNews: {
          type: Boolean,
          default: true
        },
        bookmarkAlerts: {
          type: Boolean,
          default: true
        },
        dailyDigest: {
          type: Boolean,
          default: false
        },
        quietHours: {
          enabled: {
            type: Boolean,
            default: false
          },
          start: {
            type: String,
            default: '22:00'
          },
          end: {
            type: String,
            default: '07:00'
          },
          timezone: {
            type: String,
            default: 'UTC'
          }
        }
      }
    }
  },
  {
    timestamps: true
  }
);

// Enforce provider-sub uniqueness only when a real string value exists.
userSchema.index(
  { 'authProviders.googleSub': 1 },
  {
    unique: true,
    partialFilterExpression: { 'authProviders.googleSub': { $type: 'string' } }
  }
);

userSchema.index(
  { 'authProviders.appleSub': 1 },
  {
    unique: true,
    partialFilterExpression: { 'authProviders.appleSub': { $type: 'string' } }
  }
);

module.exports = mongoose.model('User', userSchema);
