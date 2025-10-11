# Quick Setup Guide for Phase 2.1 Testing

## 🚀 Getting Started

### 1. Database Setup & Seeding
```bash
# Start PostgreSQL
docker-compose up -d postgres

# Install dependencies
npm install

# Run database migrations (if needed)
npm run migration:run

# Seed test data
npm run seed:dev
```

### 2. Start Application
```bash
# Start in development mode
npm run start:dev

# Application will be available at http://localhost:3000
```

### 3. Get User IDs for Testing

After seeding, retrieve actual user IDs:

```bash
# Get all users
curl http://localhost:3000/users | jq '.data.users[] | {name, email, id}'
```

**Expected seed users:**
- **Arjun Sharma** (arjun.sharma@email.com) - Eligible
- **Priya Patel** (priya.patel@email.com) - Eligible  
- **Rohit Kumar** (rohit.kumar@email.com) - Eligible
- **Anaya Singh** (anaya.singh@email.com) - Eligible
- **Vikash Gupta** (vikash.gupta@email.com) - Ineligible (insufficient kits)
- **Sneha Reddy** (sneha.reddy@email.com) - Ineligible (previous refund)
- **Karan Verma** (karan.verma@email.com) - Ineligible (invalid kit)

### 4. Update Postman Environment

In Postman, create environment variables:
```json
{
  "baseUrl": "http://localhost:3000",
  "arjun_user_id": "<actual-uuid-from-step-3>",
  "priya_user_id": "<actual-uuid-from-step-3>",
  "rohit_user_id": "<actual-uuid-from-step-3>",
  "vikash_user_id": "<actual-uuid-from-step-3>",
  "sneha_user_id": "<actual-uuid-from-step-3>",
  "karan_user_id": "<actual-uuid-from-step-3>"
}
```

### 5. Import Collection

1. Open Postman
2. Click **Import**
3. Select `HealthService_Phase2.1_Postman_Collection.json`
4. Set environment variables from step 4
5. Run collection tests

### 6. Quick Validation Commands

```bash
# Test health
curl http://localhost:3000/eligibility/health

# Test main endpoint (replace with actual user ID)
curl http://localhost:3000/eligibility/check/YOUR_USER_ID_HERE

# Test rules metadata
curl http://localhost:3000/eligibility/rules

# Test analytics
curl http://localhost:3000/eligibility/stats
```

## 🧪 Expected Results Summary

| User | Category | Status | Main Issue |
|------|----------|--------|------------|
| Arjun Sharma | Category A | ✅ Eligible | None |
| Priya Patel | Category A | ✅ Eligible | None |
| Rohit Kumar | Category A | ✅ Eligible | None |
| Anaya Singh | Category A | ✅ Eligible | None |
| Vikash Gupta | Category B | ❌ Ineligible | Insufficient kits (3/5) |
| Sneha Reddy | Category B | ❌ Ineligible | Previous refund |
| Karan Verma | Category B | ❌ Ineligible | Invalid kit (2 products) |

## 🔧 Troubleshooting

### Database Connection Issues
```bash
# Check PostgreSQL status
docker-compose ps

# View logs
docker-compose logs postgres

# Restart if needed
docker-compose restart postgres
```

### Application Issues
```bash
# Check application logs
npm run start:dev

# Verify TypeScript compilation
npm run build
```

### Missing Seed Data
```bash
# Re-run seeding
npm run seed:dev

# Verify users exist
curl http://localhost:3000/users
```

## 📊 Test Execution Order

1. **Health Check** - Verify service is operational
2. **Rule Metadata** - Confirm all 7 rules are loaded
3. **Individual Users** - Test each eligible/ineligible user
4. **Rule Validation** - Test individual rules
5. **Bulk Processing** - Test batch operations
6. **Analytics** - Verify statistics accuracy
7. **Error Scenarios** - Test error handling

---

**Phase 2.1 is ready for comprehensive testing! 🎉**