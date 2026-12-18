import React, { useContext, useEffect, useState } from 'react'
import { AppContext } from '../context/AppContext'
import axios from 'axios'
import { toast } from 'react-toastify'
import { useNavigate } from 'react-router-dom'


const Login = () => {
    const { token, setToken, backendUrl } = useContext(AppContext)
    const navigate = useNavigate()
    const [state, setState] = useState("Sign Up")
    const [step, setStep] = useState('phone')
    const [name, setName] = useState('')
    const [phone, setPhone] = useState('')
    const [otp, setOtp] = useState('')
    const purpose = state === 'Sign Up' ? 'signup' : 'login'

    const sendOtp = async (event) => {
        event.preventDefault()
        try {
            const { data } = await axios.post(backendUrl + '/api/user/send-otp', { phone, purpose })
            if (data.success) {
                setStep('otp')
                toast.success(data.message)
            } else {
                toast.error(data.message)
            }
        } catch (error) {
            toast.error(error.response?.data?.message || error.message)
        }
    }

    const verifyOtp = async (event) => {
        event.preventDefault()
        try {
            const { data } = await axios.post(backendUrl + '/api/user/verify-otp', { phone, otp, name, purpose })
            if (data.success) {
                localStorage.setItem('token', data.token)
                setToken(data.token)
            } else {
                toast.error(data.message)
            }
        } catch (error) {
            toast.error(error.response?.data?.message || error.message)
        }
    }

    useEffect(() => {
        if (token) {
            navigate('/')
        }

    }, [token])

    const switchMode = () => {
        setState(state === 'Sign Up' ? 'Login' : 'Sign Up')
        setStep('phone')
        setOtp('')
    }

    return (
        <form onSubmit={step === 'phone' ? sendOtp : verifyOtp} className='min-h-[80vh] flex items-center' action="">
            <div className='flex flex-col gap-3 m-auto items-start p-8 min-w-[340px] sm:w-96 border rounded-xl text-zinc-600 shadow-lg'>
                <p className='text-2xl font-semibold'>{state === 'Sign Up' ? "Create Account" : "Login"}</p>
                <p>Please {state === 'Sign Up' ? "sign up" : "log in"} with your phone number</p>
                {
                    step === 'phone'
                        ? <>
                            {
                                state === 'Sign Up' && <div className='w-full'>
                                    <p>Full Name</p>
                                    <input className='border border-zinc-300 rounded w-full p-2 mt-1' type="text" value={name} onChange={(e) => setName(e.target.value)} required />
                                </div>
                            }
                            <div className='w-full'>
                                <p>Phone Number</p>
                                <input className='border border-zinc-300 rounded w-full p-2 mt-1' type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder='9876543210' required />
                            </div>
                            <button type='submit' className='bg-primary text-white w-full py-2 rounded-md text-base'>Send OTP</button>
                        </>
                        : <>
                            <div className='w-full'>
                                <p>Enter OTP sent to {phone}</p>
                                <input className='border border-zinc-300 rounded w-full p-2 mt-1' type="text" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder='6-digit OTP' required />
                            </div>
                            <button type='submit' className='bg-primary text-white w-full py-2 rounded-md text-base'>Verify & Continue</button>
                            <p onClick={() => setStep('phone')} className='text-primary underline cursor-pointer'>Change number</p>
                        </>
                }
                <p>
                    {state === 'Sign Up' ? "Already have an account?" : "Create an new account?"}
                    <span onClick={switchMode} className='text-primary underline cursor-pointer'> {state === 'Sign Up' ? " Login here" : "click here"}</span>
                </p>
            </div>
        </form>
    )
}

export default Login
