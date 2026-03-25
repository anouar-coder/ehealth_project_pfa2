// server/utils/masking.js

// ===========================================
// HELPER FUNCTIONS
// ===========================================

function dateToAgeRange(dateString) {
    try {
        // Format: DD/MM/YYYY
        const parts = dateString.split('/');
        if (parts.length === 3) {
            const birthDate = new Date(parts[2], parts[1]-1, parts[0]);
            const age = new Date().getFullYear() - birthDate.getFullYear();
            
            if (age < 18) return '0-17 ans';
            if (age < 30) return '18-29 ans';
            if (age < 50) return '30-49 ans';
            if (age < 70) return '50-69 ans';
            return '70+ ans';
        }
        return 'Âge non disponible';
    } catch {
        return 'Âge non disponible';
    }
}

function generalizeAddress(address) {
    if (!address) return 'Localisation masquée';
    const parts = address.split(',');
    return parts.length > 1 ? parts[1].trim() : 'Localisation masquée';
}

function pseudonymizeName(name) {
    const fakeId = 'PSEUDO_' + Math.random().toString(36).substring(7);
    if (!name) return `Patient (${fakeId})`;
    const parts = name.split(' ');
    if (parts.length >= 2) {
        return `${parts[0][0]}.${parts[1][0]}. (${fakeId})`;
    }
    return `Patient (${fakeId})`;
}

function maskSSN(ssn) {
    if (!ssn) return 'XXX-XX-XXXX';
    return 'XXX-XX-' + ssn.slice(-4);
}

function maskInsuranceNumber(num) {
    if (!num) return 'INS#********';
    return 'INS#' + num.slice(-4).padStart(12, '*');

}

function maskInvoiceNumber(num) {
    if (!num) return 'INV#********';
    return 'INV#' + num.slice(-4).padStart(11, '*');
}

// ===========================================
// TABLE 3: PID MASKING
// ===========================================

function maskPIDForPatient(data) {
    return data; // Full access
}

function maskPIDForFamily(data, hasConsent = false) {
    // SANS CONSENTEMENT → ACCÈS TOTALEMENT REFUSÉ
    if (!hasConsent) {
        return {
            error: 'ACCESS_DENIED',
            message: 'Vous n\'avez pas la permission d\'accéder aux données de ce patient.',
            details: 'Le patient ne vous a pas encore accordé l\'accès.'
        };
    }
    
    // AVEC CONSENTEMENT → DONNÉES COMPLÈTES EN CLAIR
    console.log('✅ Famille approuvée - affichage des données en clair');
    return {
        ...data,  // Toutes les données en clair
        access_level: 'VISIBLE',
        message: 'Accès autorisé - données visibles'
    };
}

function maskPIDForDoctor(data) {
    return {
        FN: pseudonymizeName(data.FN),
        SSN: '⛔ CONFIDENTIEL',
        AD: '⛔ CONFIDENTIEL',
        PN: '⛔ CONFIDENTIEL',
        EM: data.EM || 'email@domain.com',
        DB: dateToAgeRange(data.DB),
        GE: data.GE || 'Non spécifié'
    };
}

function maskPIDForHospital(data) {
    return {
        FN: pseudonymizeName(data.FN),
        SSN: data.SSN || 'XXX-XX-XXXX',
        AD: data.AD || 'Adresse',
        PN: data.PN || 'Téléphone',
        EM: data.EM || 'email@domain.com',
        DB: dateToAgeRange(data.DB),
        GE: data.GE || 'Non spécifié'
    };
}

function maskPIDForInsurance(data) {
    return {
        FN: '⛔ CONFIDENTIEL',
        SSN: data.SSN || 'XXX-XX-XXXX',
        AD: '⛔ CONFIDENTIEL',
        PN: '⛔ CONFIDENTIEL',
        EM: data.EM || 'email@domain.com',
        DB: dateToAgeRange(data.DB),
        GE: 'Données de genre dans rapports agrégés'
    };
}

function maskPIDForResearcher(data) {
    return {
        FN: pseudonymizeName(data.FN),
        SSN: '⛔ CONFIDENTIEL',
        AD: generalizeAddress(data.AD),
        PN: '⛔ CONFIDENTIEL',
        EM: '⛔ CONFIDENTIEL',
        DB: dateToAgeRange(data.DB),
        GE: 'Distribution par genre dans données agrégées'
    };
}

function maskPIDForTech(data) {
    return {
        FN: pseudonymizeName(data.FN),
        SSN: '⛔ CONFIDENTIEL',
        AD: '⛔ CONFIDENTIEL',
        PN: '⛔ CONFIDENTIEL',
        EM: '⛔ CONFIDENTIEL',
        DB: dateToAgeRange(data.DB),
        GE: 'Données de genre agrégées'
    };
}

function maskPIDForLegal(data) {
    return {
        ...data,
        warning: '⚖️ Accès légal - ordre judiciaire vérifié',
        access_type: 'VConf'
    };
}

// ===========================================
// TABLE 5: MEDICAL DATA MASKING
// ===========================================

function maskMDForPatient(data) {
    return data;
}

function maskMDForFamily(data, hasConsent = false) {
    // SANS CONSENTEMENT → ACCÈS TOTALEMENT REFUSÉ
    if (!hasConsent) {
        return {
            error: 'ACCESS_DENIED',
            message: 'Vous n\'avez pas la permission d\'accéder aux données médicales de ce patient.',
            details: 'Le patient ne vous a pas encore accordé l\'accès.'
        };
    }
    
    // AVEC CONSENTEMENT → DONNÉES COMPLÈTES EN CLAIR
    console.log('✅ Famille approuvée - affichage des données médicales en clair');
    return {
        ...data,  // Toutes les données médicales en clair
        access_level: 'VISIBLE',
        message: 'Accès aux données médicales autorisé'
    };
}

function maskMDForDoctor(data) {
    return data; // Full access
}

function maskMDForHospital(data) {
    return data; // Full access
}

function maskMDForInsurance(data) {
    const masked = JSON.parse(JSON.stringify(data || {}));
    
    if (masked.CD?.diagnosis) {
        if (masked.CD.diagnosis.toLowerCase().includes('cancer')) {
            masked.CD = { diagnosis: 'Condition oncologique' };
        } else if (masked.CD.diagnosis.toLowerCase().includes('heart')) {
            masked.CD = { diagnosis: 'Condition cardiovasculaire' };
        } else {
            masked.CD = { diagnosis: 'Condition médicale' };
        }
    }
    
    if (masked.PhD?.medications) {
        masked.PhD = { summary: `${masked.PhD.medications.length} médicaments documentés` };
    }
    
    if (masked.MHD?.conditions) {
        masked.MHD = { summary: `${masked.MHD.conditions.length} conditions` };
    }
    
    delete masked.MIoTD;
    delete masked.TD;
    
    return masked;
}

function maskMDForResearcher(data) {
    const masked = JSON.parse(JSON.stringify(data || {}));
    
    if (masked.CD?.diagnosis) {
        masked.CD = { diagnosis: 'Condition médicale (généralisée pour recherche)' };
    }
    
    if (masked.PhD?.medications) {
        const categories = [...new Set(masked.PhD.medications.map(m => 
            (m.name || '').split(' ')[0] + ' class'
        ))];
        masked.PhD = {
            summary: `${masked.PhD.medications.length} médicaments`,
            categories: categories
        };
    }
    
    if (masked.MHD) {
        const conditionCount = masked.MHD.conditions?.length || 0;
        masked.MHD = { summary: `${conditionCount} conditions documentées` };
    }
    
    if (masked.MIoTD?.heartRate) {
        const avg = masked.MIoTD.heartRate.reduce((s, r) => s + (r.value || 0), 0) / masked.MIoTD.heartRate.length;
        masked.MIoTD = { summary: `Fréquence cardiaque moyenne: ${Math.round(avg)} bpm` };
    } else {
        delete masked.MIoTD;
    }
    
    delete masked.TD;
    
    return masked;
}

function maskMDForTech(data) {
    return maskMDForResearcher(data);
}

function maskMDForLegal(data) {
    return {
        ...data,
        warning: '⚖️ Accès légal - ordre judiciaire vérifié',
        access_type: 'VConf'
    };
}

// ===========================================
// TABLE 8: AFD MASKING
// ===========================================

function maskAFDForPatient(data) {
    return data;
}

function maskAFDForFamily(data, hasConsent = false) {
    // SANS CONSENTEMENT → ACCÈS TOTALEMENT REFUSÉ
    if (!hasConsent) {
        return {
            error: 'ACCESS_DENIED',
            message: 'Vous n\'avez pas la permission d\'accéder aux données financières de ce patient.',
            details: 'Le patient ne vous a pas encore accordé l\'accès.'
        };
    }
    
    // AVEC CONSENTEMENT → DONNÉES COMPLÈTES EN CLAIR
    console.log('✅ Famille approuvée - affichage des données financières en clair');
    return {
        ...data,  // Toutes les données financières en clair
        access_level: 'VISIBLE',
        message: 'Accès aux données financières autorisé'
    };
}

function maskAFDForDoctor(data) {
    return {
        ADNonClin: maskInsuranceNumber(data?.ADNonClin?.insuranceNumber),
        ADClin: data?.ADClin ? {
            admissionDate: data.ADClin.admissionDate ? 
                new Date(data.ADClin.admissionDate).toISOString().substring(0, 7) : 'Date masquée',
            dischargeDate: data.ADClin.dischargeDate ? 
                new Date(data.ADClin.dischargeDate).toISOString().substring(0, 7) : 'Date masquée'
        } : {},
        FD: maskInvoiceNumber(data?.FD?.invoiceNumber)
    };
}

function maskAFDForHospital(data) {
    return {
        ADNonClin: maskInsuranceNumber(data?.ADNonClin?.insuranceNumber),
        ADClin: data?.ADClin ? {
            admissionDate: data.ADClin.admissionDate ? 
                new Date(data.ADClin.admissionDate).toISOString().substring(0, 7) : 'Date masquée',
            hospitalUnit: data.ADClin.hospitalUnit || 'Service'
        } : {},
        FD: {
            summary: 'Données financières disponibles en agrégé',
            costRange: data?.FD?.totalCost ? 
                (parseFloat(data.FD.totalCost) > 5000 ? 'Élevé' : 'Moyen') : 'Disponible'
        }
    };
}

function maskAFDForInsurance(data) {
    return {
        ADNonClin: maskInsuranceNumber(data?.ADNonClin?.insuranceNumber),
        ADClin: data?.ADClin ? {
            admissionDate: data.ADClin.admissionDate ? 
                new Date(data.ADClin.admissionDate).toISOString().substring(0, 7) : 'Date masquée'
        } : {},
        FD: data?.FD || { summary: 'Données financières disponibles' }
        
    };
}

function maskAFDForResearcher(data) {
    return {
        ADNonClin: maskInsuranceNumber(data?.ADNonClin?.insuranceNumber),
        ADClin: { summary: 'Données administratives disponibles en agrégé' },
        FD: { summary: 'Données financières agrégées pour la recherche' }
    };
}

function maskAFDForTech(data) {
    return {
        ADNonClin: '⛔ CONFIDENTIEL',
        ADClin: '⛔ CONFIDENTIEL',
        FD: maskInvoiceNumber(data?.FD?.invoiceNumber)
    };
}

function maskAFDForLegal(data) {
    return {
        ...data,
        warning: '⚖️ Accès légal - ordre judiciaire vérifié',
        access_type: 'VConf'
    };
}

// ===========================================
// MAIN MASKING FUNCTION
// ===========================================

function applyMasking(patientData, role, category, hasConsent = false) {
    console.log(`🎭 Application masquage - Rôle: ${role}, Catégorie: ${category}, Consentement: ${hasConsent}`);
    
    if (!patientData) {
        return { error: 'Données patient non disponibles' };
    }
    
    try {
        // PATIENT (PA)
        if (role === 'PA') {
            if (category === 0) return maskPIDForPatient(patientData.pid);
            if (category === 1) return maskMDForPatient(patientData.md);
            if (category === 2) return maskAFDForPatient(patientData.afd);
        }
        
        // FAMILY (PF) - VÉRIFICATION DU CONSENTEMENT
        if (role === 'PF') {
            // SANS CONSENTEMENT → ACCÈS REFUSÉ
            if (!hasConsent) {
                return {
                    error: 'ACCESS_DENIED',
                    message: 'Accès refusé - Vous n\'avez pas la permission de consulter les données de ce patient.',
                    details: 'Demandez au patient de vous ajouter à sa liste d\'accès autorisés.'
                };
            }
            
            // AVEC CONSENTEMENT → DONNÉES COMPLÈTES EN CLAIR
            console.log('✅ Consentement OK - Affichage des données en clair');
            if (category === 0) return maskPIDForFamily(patientData.pid, true);
            if (category === 1) return maskMDForFamily(patientData.md, true);
            if (category === 2) return maskAFDForFamily(patientData.afd, true);
        }
        
        // DOCTOR (HP)
        if (role === 'HP') {
            if (category === 0) return maskPIDForDoctor(patientData.pid);
            if (category === 1) return maskMDForDoctor(patientData.md);
            if (category === 2) return maskAFDForDoctor(patientData.afd);
        }
        
        // HOSPITAL (HI)
        if (role === 'HI') {
            if (category === 0) return maskPIDForHospital(patientData.pid);
            if (category === 1) return maskMDForHospital(patientData.md);
            if (category === 2) return maskAFDForHospital(patientData.afd);
        }
        
        // INSURANCE (IN)
        if (role === 'IN') {
            if (category === 0) return maskPIDForInsurance(patientData.pid);
            if (category === 1) return maskMDForInsurance(patientData.md);
            if (category === 2) return maskAFDForInsurance(patientData.afd);
        }
        
        // RESEARCHER (RE)
        if (role === 'RE') {
            if (category === 0) return maskPIDForResearcher(patientData.pid);
            if (category === 1) return maskMDForResearcher(patientData.md);
            if (category === 2) return maskAFDForResearcher(patientData.afd);
        }
        
        // TECH SYSTEM (TS)
        if (role === 'TS') {
            if (category === 0) return maskPIDForTech(patientData.pid);
            if (category === 1) return maskMDForTech(patientData.md);
            if (category === 2) return maskAFDForTech(patientData.afd);
        }
        
        // LEGAL (LS)
        if (role === 'LS') {
            if (category === 0) return maskPIDForLegal(patientData.pid);
            if (category === 1) return maskMDForLegal(patientData.md);
            if (category === 2) return maskAFDForLegal(patientData.afd);
        }
        
    } catch (error) {
        console.error('❌ Erreur masquage:', error);
        return { error: 'Échec du masquage des données' };
    }
    
    return patientData;
}

module.exports = { applyMasking };