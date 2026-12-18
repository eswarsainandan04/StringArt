import uuid
import time
import razorpay
from typing import Optional, Dict, Any, Tuple
from urllib.parse import quote
from sqlalchemy.orm import Session
from sqlalchemy import text
from fastapi import HTTPException
from config import settings, Settings


def calculate_plan_pricing(plan: str, entered_credits: Optional[int] = None) -> Tuple[int, float]:
    """Calculates allocated credits and purchase amount based on selected plan and .env constants."""
    plan_key = plan.lower().strip()
    current_settings = Settings()
    rate = current_settings.RUPEES_PER_ART

    if plan_key == "silver":
        credits = current_settings.SILVER_CREDITS
        amount = float(credits * rate)
    elif plan_key == "gold":
        credits = current_settings.GOLD_CREDITS
        amount = float(credits * rate)
    elif plan_key == "platinum":
        credits = current_settings.PLATINUM_CREDITS
        amount = float(credits * rate)
    elif plan_key == "custom":
        if not entered_credits or entered_credits <= 0:
            raise HTTPException(
                status_code=400,
                detail="For custom plan, 'entered_credits' must be a positive integer greater than 0."
            )
        credits = int(entered_credits)
        amount = float(credits * rate)
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid plan '{plan}'. Allowed plans: silver, gold, platinum, custom."
        )

    return credits, amount


def launch_payment(
    db: Session,
    user_id: str,
    plan: str,
    entered_credits: Optional[int] = None
) -> Dict[str, Any]:
    """
    Initiates Razorpay payment order:
    1. Validates user existence.
    2. Calculates amount & credits based on plan.
    3. Creates Razorpay Order via Official API.
    4. Inserts pending record into PostgreSQL 'payments' table.
    5. Returns Order ID and Key ID for Mobile App checkout.
    """
    # 1. Verify user exists
    user_check = db.execute(
        text("SELECT user_id FROM users WHERE user_id = :user_id"),
        {"user_id": user_id}
    ).fetchone()

    if not user_check:
        raise HTTPException(status_code=404, detail=f"User '{user_id}' does not exist.")

    # 2. Calculate pricing
    credits, purchase_amount = calculate_plan_pricing(plan, entered_credits)

    # 3. Generate unique payment UUID
    payment_id = uuid.uuid4()
    amount_in_paise = int(round(purchase_amount * 100))
    clean_receipt = str(payment_id).replace("-", "")[:30]

    # 4. Create Razorpay Order
    order_id = ""
    try:
        client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))
        razorpay_order = client.order.create({
            "amount": amount_in_paise,
            "currency": "INR",
            "receipt": f"rcpt_{clean_receipt[:20]}",
            "notes": {
                "user_id": str(user_id),
                "plan": plan.lower().strip(),
                "credits": str(credits),
            }
        })
        order_id = razorpay_order.get("id")
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to create Razorpay order: {str(e)}"
        )

    # 5. Insert pending order into payments table
    db.execute(
        text("""
            INSERT INTO payments (payment_id, user_id, plan, purchase_amount, status, order_id)
            VALUES (:payment_id, :user_id, :plan, :purchase_amount, 'pending', :order_id)
        """),
        {
            "payment_id": payment_id,
            "user_id": user_id,
            "plan": plan.lower().strip(),
            "purchase_amount": purchase_amount,
            "order_id": order_id,
        }
    )
    db.commit()

    return {
        "payment_id": str(payment_id),
        "user_id": str(user_id),
        "plan": plan.lower().strip(),
        "credits": credits,
        "purchase_amount": purchase_amount,
        "order_id": order_id,
        "key_id": settings.RAZORPAY_KEY_ID,
        "currency": "INR"
    }


def fulfill_successful_payment(
    db: Session,
    payment,
    effective_order_id: str,
    rzp_payment_id: Optional[str] = None,
    rzp_signature: Optional[str] = None,
    payment_method: Optional[str] = None,
    transaction_ref: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Fulfills a successful payment:
    - Marks payments.status = 'success'
    - Updates credits table with new wallet balance
    - Returns standardized response dict
    """
    # Prevent double-processing
    if payment.status == "success":
        wallet_bal = get_user_wallet(db, str(payment.user_id))
        return {
            "status": "success",
            "payment_id": str(payment.payment_id),
            "credits_added": 0,
            "payment_method": payment_method or getattr(payment, "payment_method", "razorpay"),
            "wallet": wallet_bal,
            "message": "Payment already verified successfully."
        }

    current_settings = Settings()
    rate = current_settings.RUPEES_PER_ART or 1
    credits_to_add = int(float(payment.purchase_amount) / rate)

    # Update payments table
    db.execute(
        text("""
            UPDATE payments 
            SET status = 'success', 
                order_id = COALESCE(:order_id, order_id),
                razorpay_payment_id = COALESCE(:razorpay_payment_id, razorpay_payment_id),
                razorpay_signature = COALESCE(:razorpay_signature, razorpay_signature),
                payment_method = COALESCE(:payment_method, payment_method),
                transaction_ref = :transaction_ref, 
                verified_at = CURRENT_TIMESTAMP 
            WHERE payment_id = :payment_id
        """),
        {
            "payment_id": payment.payment_id,
            "order_id": effective_order_id,
            "razorpay_payment_id": rzp_payment_id,
            "razorpay_signature": rzp_signature,
            "payment_method": payment_method or "razorpay",
            "transaction_ref": transaction_ref or rzp_payment_id or "RAZORPAY_VERIFIED"
        }
    )

    # Upsert into credits table
    result = db.execute(
        text("""
            INSERT INTO credits (user_id, wallet, updated_at)
            VALUES (:user_id, :credits, CURRENT_TIMESTAMP)
            ON CONFLICT (user_id) 
            DO UPDATE SET 
                wallet = credits.wallet + EXCLUDED.wallet, 
                updated_at = CURRENT_TIMESTAMP
            RETURNING wallet
        """),
        {
            "user_id": str(payment.user_id),
            "credits": credits_to_add
        }
    ).fetchone()

    db.commit()
    new_wallet = result[0] if result else credits_to_add

    return {
        "status": "success",
        "payment_id": str(payment.payment_id),
        "credits_added": credits_to_add,
        "payment_method": payment_method or "razorpay",
        "wallet": new_wallet
    }


def check_and_fulfill_razorpay_order(
    db: Session,
    payment,
    effective_order_id: str,
    effective_ref: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    """
    Directly queries Razorpay's API to inspect if the order was paid/captured.
    If paid, fulfills the payment and returns the success dict.
    Returns None if not paid.
    """
    if not effective_order_id:
        return None
    try:
        client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))

        # 1. Fetch order details from Razorpay
        order_info = client.order.fetch(effective_order_id)
        is_paid = (order_info.get("status") == "paid") or (order_info.get("amount_paid", 0) > 0)

        # 2. Fetch payments collection for this order
        payments_resp = client.order.payments(effective_order_id)
        items = payments_resp.get("items", []) if isinstance(payments_resp, dict) else []

        captured_item = None
        for p in items:
            if p.get("status") in ("captured", "authorized"):
                captured_item = p
                is_paid = True
                break

        # If not paid yet, pause 1 second and retry once to absorb the race condition
        # where user closes modal immediately while Razorpay finishes recording capture
        if not is_paid:
            time.sleep(1.0)
            order_info = client.order.fetch(effective_order_id)
            is_paid = (order_info.get("status") == "paid") or (order_info.get("amount_paid", 0) > 0)
            if not is_paid:
                payments_resp = client.order.payments(effective_order_id)
                items = payments_resp.get("items", []) if isinstance(payments_resp, dict) else []
                for p in items:
                    if p.get("status") in ("captured", "authorized"):
                        captured_item = p
                        is_paid = True
                        break

        if is_paid:
            rzp_payment_id = captured_item.get("id") if captured_item else (items[0].get("id") if items else None)
            payment_method = (captured_item.get("method") if captured_item else "razorpay") or "razorpay"
            print(f"[RAZORPAY SERVER RECONCILED] Order {effective_order_id} verified as paid (Payment: {rzp_payment_id})")
            return fulfill_successful_payment(
                db=db,
                payment=payment,
                effective_order_id=effective_order_id,
                rzp_payment_id=rzp_payment_id,
                payment_method=payment_method,
                transaction_ref=effective_ref or rzp_payment_id or "RAZORPAY_SERVER_VERIFIED"
            )
    except Exception as e:
        print(f"[RAZORPAY CHECK NOTICE] Error checking order {effective_order_id}: {e}")
    return None


def fulfill_by_razorpay_order_id(
    db: Session,
    order_id: str,
    rzp_payment_id: Optional[str] = None,
    payment_method: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    """Used by Webhooks to fulfill payment strictly by order_id."""
    payment = db.execute(
        text("""
            SELECT payment_id, user_id, plan, purchase_amount, status, order_id
            FROM payments 
            WHERE order_id = :order_id 
            FOR UPDATE
        """),
        {"order_id": order_id}
    ).fetchone()

    if not payment:
        return None

    if payment.status == "success":
        wallet_bal = get_user_wallet(db, str(payment.user_id))
        return {"status": "success", "payment_id": str(payment.payment_id), "wallet": wallet_bal}

    return fulfill_successful_payment(
        db=db,
        payment=payment,
        effective_order_id=order_id,
        rzp_payment_id=rzp_payment_id,
        payment_method=payment_method or "razorpay",
        transaction_ref=rzp_payment_id or "RAZORPAY_WEBHOOK_VERIFIED"
    )


def verify_payment(
    db: Session,
    payment_id: str,
    status: str,
    razorpay_order_id: Optional[str] = None,
    razorpay_payment_id: Optional[str] = None,
    razorpay_signature: Optional[str] = None,
    transaction_ref: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Verifies payment completion:
    - If status == 'SUCCESS': verifies Razorpay HMAC signature or queries Razorpay order status, marks payments.status='success', credits user wallet.
    - If status in ('CHECK', 'FAILURE', 'CANCELLED'): always checks Razorpay API first. If paid, credits wallet! If truly unpaid, marks failed or pending.
    """
    effective_ref = transaction_ref
    # 1. Query existing payment
    payment = db.execute(
        text("""
            SELECT payment_id, user_id, plan, purchase_amount, status, order_id
            FROM payments 
            WHERE payment_id = :payment_id 
            FOR UPDATE
        """),
        {"payment_id": payment_id}
    ).fetchone()

    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found.")

    # Ownership check: Ensure the payment belongs to the calling user
    if user_id and str(payment.user_id) != str(user_id):
        raise HTTPException(status_code=403, detail="You are not authorized to verify this payment.")

    # Prevent double-processing
    if payment.status == "success":
        wallet_bal = get_user_wallet(db, str(payment.user_id))
        return {
            "status": "success",
            "payment_id": str(payment.payment_id),
            "message": "Payment already verified successfully.",
            "wallet": wallet_bal
        }

    effective_order_id = razorpay_order_id or payment.order_id

    # 2. Process Success Status
    if status.upper() == "SUCCESS":
        # If signature and payment id provided, verify via HMAC
        if razorpay_signature and razorpay_payment_id and effective_order_id:
            try:
                client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))
                client.utility.verify_payment_signature({
                    "razorpay_order_id": effective_order_id,
                    "razorpay_payment_id": razorpay_payment_id,
                    "razorpay_signature": razorpay_signature
                })

                payment_method = "razorpay"
                try:
                    rzp_pay = client.payment.fetch(razorpay_payment_id)
                    payment_method = rzp_pay.get("method") or "razorpay"
                except Exception:
                    pass

                return fulfill_successful_payment(
                    db=db,
                    payment=payment,
                    effective_order_id=effective_order_id,
                    rzp_payment_id=razorpay_payment_id,
                    rzp_signature=razorpay_signature,
                    payment_method=payment_method,
                    transaction_ref=effective_ref or razorpay_payment_id
                )
            except Exception as sig_err:
                print(f"[RAZORPAY SIG MISMATCH] {sig_err}. Re-checking order status via API...")

        # If HMAC fails or signature was not passed, verify directly with Razorpay order API
        verified = check_and_fulfill_razorpay_order(
            db=db,
            payment=payment,
            effective_order_id=effective_order_id,
            effective_ref=effective_ref
        )
        if verified:
            return verified

        raise HTTPException(
            status_code=400,
            detail="Razorpay payment verification failed: order not confirmed as paid."
        )

    # 3. Process CHECK, FAILURE or CANCELLED Status
    else:
        # ALWAYS check with Razorpay first! Even if modal was dismissed or client sent FAILURE,
        # the user may have actually paid and then closed the popup immediately!
        verified = check_and_fulfill_razorpay_order(
            db=db,
            payment=payment,
            effective_order_id=effective_order_id,
            effective_ref=effective_ref
        )
        if verified:
            return verified

        # Razorpay confirms this order was NOT paid
        if status.upper() in ("FAILURE", "CANCELLED"):
            db.execute(
                text("""
                    UPDATE payments 
                    SET status = 'failed', 
                        razorpay_payment_id = :razorpay_payment_id,
                        transaction_ref = :transaction_ref,
                        verified_at = CURRENT_TIMESTAMP 
                    WHERE payment_id = :payment_id
                """),
                {
                    "payment_id": payment_id,
                    "razorpay_payment_id": razorpay_payment_id,
                    "transaction_ref": effective_ref or "PAYMENT_CANCELLED"
                }
            )
            db.commit()

            wallet_bal = get_user_wallet(db, str(payment.user_id))
            return {
                "status": "failed",
                "payment_id": str(payment.payment_id),
                "message": "Payment was marked as failed or cancelled.",
                "wallet": wallet_bal
            }
        else: # "CHECK" status
            wallet_bal = get_user_wallet(db, str(payment.user_id))
            return {
                "status": "pending",
                "payment_id": str(payment.payment_id),
                "message": "Payment is not yet completed.",
                "wallet": wallet_bal
            }


def get_user_wallet(db: Session, user_id: str) -> int:
    """Returns current wallet credits from credits table. Returns 0 if not present."""
    row = db.execute(
        text("SELECT wallet FROM credits WHERE user_id = :user_id"),
        {"user_id": user_id}
    ).fetchone()

    if row is not None:
        return int(row[0])

    return 0
