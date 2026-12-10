// ==================== SUCCESS RESPONSE ====================

export interface ApiResponse<T> {
    success: true;
    data: T;
}


// ==================== MESSAGE RESPONSE ====================

export interface ApiMessageResponse {
    success: true;
    message: string;
}


// ==================== ERROR RESPONSE ====================

export interface ApiErrorResponse {
    success: false;
    message: string;
}


// ==================== API RESULT ====================

export type ApiResult<T> =
    | ApiResponse<T>
    | ApiErrorResponse;